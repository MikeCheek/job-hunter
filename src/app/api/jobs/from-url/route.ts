import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { AiService } from "@/lib/ai"
import { extractedJobSchema } from "@/lib/ai/schemas/extracted-job"
import { buildJobExtractionPrompt } from "@/lib/ai/prompts/job-extraction"
import { ManualJobService } from "@/lib/services/job-search/manual"
import axios from "axios"
import * as cheerio from "cheerio"

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json()
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "A job posting URL is required" }, { status: 400 })
    }

    let html: string
    try {
      const response = await axios.get(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        timeout: 15000,
      })
      html = response.data
    } catch (fetchError) {
      const message = fetchError instanceof Error ? fetchError.message : "Unknown error"
      return NextResponse.json(
        { error: `Could not fetch that URL: ${message}. Some sites block automated requests.` },
        { status: 400 }
      )
    }

    const $ = cheerio.load(html)
    $("script, style, nav, header, footer, noscript, svg, iframe").remove()
    const pageText = $("body").text().replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 15000)

    if (!pageText || pageText.length < 50) {
      return NextResponse.json(
        { error: "Couldn't find any readable content at that URL — the page may require JavaScript to load." },
        { status: 400 }
      )
    }

    const profile = await db.profile.findFirst()
    const settings = profile
      ? await db.userSettings.findUnique({ where: { profileId: profile.id } })
      : null

    try {
      const aiService = new AiService({
        defaultAiProvider: settings?.defaultAiProvider ?? "openrouter",
        openrouterApiKey: settings?.openrouterApiKey ?? null,
        openrouterModel: settings?.openrouterModel ?? null,
        ollamaBaseUrl: settings?.ollamaBaseUrl ?? null,
        ollamaModel: settings?.ollamaModel ?? null,
        temperature: settings?.temperature ?? 0.7,
      } as any)

      const prompt = buildJobExtractionPrompt(pageText)
      const response = await (aiService as any).callProvider(
        prompt,
        "You are an expert at parsing job postings. Always respond with valid JSON only. Never add commentary.",
        0.2,
        4096
      )

      const jsonMatch = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : (response.match(/\{[\s\S]*\}/)?.[0] ?? response.trim())
      const raw = JSON.parse(jsonStr)
      const extracted = extractedJobSchema.parse(raw)

      return NextResponse.json({ ...extracted, sourceUrl: url, usedAi: true })
    } catch (aiError) {
      // No AI configured, or the AI call/parse failed — fall back to
      // heuristic regex-based extraction so the feature still works.
      console.warn("AI job extraction failed, falling back to heuristic parsing:", aiError)
      const manualService = new ManualJobService()
      const parsed = await manualService.parseJobDescription(pageText)
      return NextResponse.json({
        title: parsed.title,
        company: parsed.company,
        location: parsed.location,
        description: parsed.description,
        requirements: [],
        responsibilities: [],
        salaryMin: null,
        salaryMax: null,
        currency: "",
        jobType: "",
        remote: false,
        sourceUrl: url,
        usedAi: false,
        aiError: aiError instanceof Error ? aiError.message : "AI extraction failed",
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to extract job from URL"
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
