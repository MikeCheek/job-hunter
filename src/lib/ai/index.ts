import type { UserSettings } from "@prisma/client"
import type { AiProvider } from "./providers/types"
import { OpenRouterProvider } from "./providers/openrouter"
import { OllamaProvider } from "./providers/ollama"
import { buildJobAnalysisPrompt } from "./prompts/job-analysis"
import { buildCvGenerationPrompt, buildCvCustomizePrompt } from "./prompts/cv-generation"
import { buildCoverLetterPrompt } from "./prompts/cover-letter"
import { buildSummaryPrompt } from "./prompts/summary"
import { jobAnalysisSchema } from "./schemas/job-analysis"
import { cvContentSchema } from "./schemas/cv-content"
import { coverLetterSchema } from "./schemas/cover-letter"
import type { JobAnalysisResult } from "@/types"
import type { CvContent, CoverLetterContent } from "@/types"

function extractJson(text: string): string {
  const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim()
  }

  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    return jsonMatch[0]
  }

  const arrayMatch = text.match(/\[[\s\S]*\]/)
  if (arrayMatch) {
    return arrayMatch[0]
  }

  return text.trim()
}

export class AiService {
  private primaryProvider: AiProvider

  constructor(settings: UserSettings) {
    const providerName = settings.defaultAiProvider ?? "openrouter"

    if (providerName === "ollama") {
      this.primaryProvider = new OllamaProvider(
        settings.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || undefined,
        settings.ollamaModel || process.env.OLLAMA_MODEL || undefined
      )
    } else {
      // The API key is intentionally environment-only, not stored via
      // Settings — set OPENROUTER_API_KEY in your deployment environment.
      const apiKey = process.env.OPENROUTER_API_KEY
      if (!apiKey) {
        throw new Error(
          "OpenRouter is selected as your AI provider (in Settings), but OPENROUTER_API_KEY is not set in the environment."
        )
      }
      this.primaryProvider = new OpenRouterProvider(
        apiKey,
        settings.openrouterModel || process.env.OPENROUTER_MODEL || undefined
      )
    }
  }

  private async callProvider(
    prompt: string,
    systemPrompt?: string,
    temperature?: number,
    maxTokens?: number
  ): Promise<string> {
    const options = {
      systemPrompt,
      temperature: temperature ?? 0.7,
      maxTokens: maxTokens ?? 4096,
    }

    try {
      return await this.primaryProvider.generate(prompt, options)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error"
      throw new Error(`${this.primaryProvider.name} request failed: ${message}`)
    }
  }

  async analyzeJobFit(
    job: any,
    profile: any,
    settings?: { temperature?: number }
  ): Promise<JobAnalysisResult> {
    const prompt = buildJobAnalysisPrompt(job, profile)

    const response = await this.callProvider(
      prompt,
      "You are an expert career advisor. Always respond with valid JSON only.",
      settings?.temperature ?? 0.3
    )

    const json = extractJson(response)
    const parsed = jobAnalysisSchema.parse(JSON.parse(json))
    return parsed
  }

  async generateCvContent(
    job: any,
    profile: any,
    focus: string[],
    settings?: { temperature?: number }
  ): Promise<CvContent> {
    const prompt = buildCvGenerationPrompt(job, profile, focus)

    const response = await this.callProvider(
      prompt,
      "You are an expert CV writer. Always respond with valid JSON only.",
      settings?.temperature ?? 0.7
    )

    const json = extractJson(response)
    const parsed = cvContentSchema.parse(JSON.parse(json))
    return parsed
  }

  async customizeCv(
    baseLatex: string,
    job: any,
    profile: any,
    settings?: { temperature?: number }
  ): Promise<string> {
    const prompt = buildCvCustomizePrompt(baseLatex, job, profile)

    const response = await this.callProvider(
      prompt,
      "You are an expert LaTeX CV writer. Return only valid LaTeX code.",
      settings?.temperature ?? 0.5
    )

    const codeBlockMatch = response.match(/```(?:latex)?\s*\n?([\s\S]*?)\n?\s*```/)
    if (codeBlockMatch) {
      return codeBlockMatch[1].trim()
    }

    return response.trim()
  }

  async generateCoverLetter(
    job: any,
    profile: any,
    settings?: { temperature?: number }
  ): Promise<CoverLetterContent> {
    const prompt = buildCoverLetterPrompt(job, profile)

    const response = await this.callProvider(
      prompt,
      "You are an expert cover letter writer. Always respond with valid JSON only.",
      settings?.temperature ?? 0.7
    )

    const json = extractJson(response)
    const parsed = coverLetterSchema.parse(JSON.parse(json))
    return parsed
  }

  async generateSummary(
    profile: any,
    settings?: { temperature?: number }
  ): Promise<string> {
    const prompt = buildSummaryPrompt(profile)

    const response = await this.callProvider(
      prompt,
      "You are an expert professional profile writer. Return only the summary text.",
      settings?.temperature ?? 0.7
    )

    return response.trim()
  }

  async checkAvailability(): Promise<{ primary: boolean }> {
    const primary = await this.primaryProvider.isAvailable()
    return { primary }
  }
}
