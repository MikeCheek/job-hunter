import { NextRequest, NextResponse } from "next/server"
import { getAiService } from "@/lib/ai"
import { searchQuerySchema } from "@/lib/ai/schemas/search-query"
import { buildSearchQueryPrompt } from "@/lib/ai/prompts/search-query-extraction"
import { extractJsonFromAiResponse } from "@/lib/ai/json-extraction"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const prompt: string = body.prompt || ""
    if (!prompt.trim()) {
      return NextResponse.json({ error: "Describe what you're looking for" }, { status: 400 })
    }
    const requestedLocations: string[] = Array.isArray(body.locations) ? body.locations.filter(Boolean) : []
    if (requestedLocations.length === 0) {
      return NextResponse.json({ error: "At least one location is required" }, { status: 400 })
    }

    const { ai, reason } = await getAiService()
    if (!ai) {
      return NextResponse.json({ error: reason }, { status: 400 })
    }

    let parsed
    try {
      const response = await ai.generateRaw(
        buildSearchQueryPrompt(prompt),
        "You are an expert at parsing job search requests. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning.",
        undefined,
        2048
      )
      const jsonStr = extractJsonFromAiResponse(response)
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
