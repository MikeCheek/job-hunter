import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { AiService } from "@/lib/ai"
import { searchQuerySchema } from "@/lib/ai/schemas/search-query"
import { buildSearchQueryPrompt } from "@/lib/ai/prompts/search-query-extraction"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const prompt: string = body.prompt || ""
    if (!prompt.trim()) {
      return NextResponse.json({ error: "Describe what you're looking for" }, { status: 400 })
    }

    const profile = await db.profile.findFirst()
    const settings = profile
      ? await db.userSettings.findUnique({ where: { profileId: profile.id } })
      : null

    const hasAi = Boolean(
      settings && (process.env.OPENROUTER_API_KEY || settings.defaultAiProvider === "ollama")
    )
    if (!hasAi) {
      return NextResponse.json(
        { error: "No AI provider configured. Select a provider in Settings, and make sure OPENROUTER_API_KEY is set in the environment (or Ollama is reachable)." },
        { status: 400 }
      )
    }

    let parsed
    try {
      const aiService = new AiService(settings!)
      const aiPrompt = buildSearchQueryPrompt(prompt)
      const response = await (aiService as any).callProvider(
        aiPrompt,
        "You are an expert at parsing job search requests. Always respond with valid JSON only. Never add commentary.",
        0.2,
        1024
      )
      const jsonMatch = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : (response.match(/\{[\s\S]*\}/)?.[0] ?? response.trim())
      parsed = searchQuerySchema.parse(JSON.parse(jsonStr))
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to parse search prompt"
      return NextResponse.json({ error: message }, { status: 400 })
    }

    // Explicit fields the user set directly take priority over — or
    // supplement — whatever the AI inferred from the free-text prompt.
    const explicitLocations: string[] = Array.isArray(body.locations) ? body.locations.filter(Boolean) : []
    const locations = explicitLocations.length > 0 ? explicitLocations : parsed.locations
    const seniorityLevel = body.seniorityLevel || parsed.seniorityLevel
    const jobType = body.jobType || parsed.jobType
    const remote = typeof body.remote === "boolean" ? body.remote : parsed.remote

    if (parsed.keywords.length === 0) {
      return NextResponse.json(
        { error: "Couldn't figure out what role(s) to search for from that description — try being more specific about the job title or role." },
        { status: 400 }
      )
    }

    return NextResponse.json({
      keywords: parsed.keywords,
      locations,
      seniorityLevel,
      jobType,
      remote,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to parse search prompt"
    console.error("Search prompt parsing failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
