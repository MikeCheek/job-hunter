import { NextRequest, NextResponse } from "next/server"
import { getAiService } from "@/lib/ai"
import { extractedJobSchema } from "@/lib/ai/schemas/extracted-job"
import { buildJobExtractionPrompt } from "@/lib/ai/prompts/job-extraction"
import { extractJsonFromAiResponse } from "@/lib/ai/json-extraction"
import { ManualJobService } from "@/lib/services/job-search/manual"
import { checkedSalary } from "@/lib/ai/schemas/salary-fields"
import { parseSalary } from "@/lib/salary"
import { detectJobType, detectRemote } from "@/lib/services/job-local-extraction"
import { fetchJobPage, readJobPage } from "@/lib/services/job-page"
import { seniorityLabel } from "@/lib/services/job-search/normalize"

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json()
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "A job posting URL is required" }, { status: 400 })
    }

    let html: string
    try {
      html = await fetchJobPage(url)
    } catch (fetchError) {
      const message = fetchError instanceof Error ? fetchError.message : "Unknown error"
      return NextResponse.json(
        { error: `Could not fetch that URL: ${message}. Some sites, Indeed among them, block apps: open it in your browser and press the Save button there, or paste its text into the fields below.` },
        { status: 400 }
      )
    }

    const { text: pageText, description: ownText } = readJobPage(html, url)

    if (!pageText || pageText.length < 50) {
      return NextResponse.json(
        { error: "Couldn't find any readable content at that URL — the page may require JavaScript to load." },
        { status: 400 }
      )
    }

    try {
      const { ai: aiService, reason } = await getAiService()
      if (!aiService) throw new Error(reason)

      const prompt = buildJobExtractionPrompt(pageText, Boolean(ownText))
      const response = await aiService.generateRaw(
        prompt,
        "You are an expert at parsing job postings. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning."
      )

      const jsonStr = extractJsonFromAiResponse(response)
      const raw = JSON.parse(jsonStr)
      const extracted = extractedJobSchema.parse(raw)

      return NextResponse.json({
        ...extracted,
        seniorityLevel: seniorityLabel(extracted.seniorityLevel) ?? "",
        salaryMin: null,
        salaryMax: null,
        currency: "",
        salaryPeriod: "",
        ...checkedSalary(extracted, pageText),
        sourceUrl: url,
        usedAi: true,
      })
    } catch (aiError) {
      // No AI configured, or the AI call/parse failed — fall back to
      // heuristic regex-based extraction so the feature still works.
      console.warn("AI job extraction failed, falling back to heuristic parsing:", aiError)
      const manualService = new ManualJobService()
      const parsed = await manualService.parseJobDescription(pageText)
      const salary = parseSalary(pageText)
      return NextResponse.json({
        title: parsed.title,
        company: parsed.company,
        location: parsed.location,
        description: parsed.description,
        requirements: [],
        responsibilities: [],
        salaryMin: salary?.min ?? null,
        salaryMax: salary?.max ?? null,
        currency: salary?.currency ?? "",
        salaryPeriod: salary?.period ?? "",
        jobType: detectJobType(pageText, parsed.title) ?? "",
        remote: detectRemote(pageText, parsed.title, parsed.location),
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
