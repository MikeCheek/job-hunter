import type { UserSettings } from "@prisma/client"
import { db } from "@/lib/db"
import type { AiProvider } from "./providers/types"
import { OpenRouterProvider } from "./providers/openrouter"
import { OllamaProvider } from "./providers/ollama"
import { LocalAiLabProvider, LOCAL_AI_PROVIDER } from "./providers/local-ai-lab"
import { buildJobAnalysisPrompt } from "./prompts/job-analysis"
import { buildJobEnrichAndAnalyzePrompt } from "./prompts/job-enrich-and-analyze"
import { jobAnalysisSchema } from "./schemas/job-analysis"
import { jobEnrichAndAnalyzeSchema, type JobEnrichAndAnalyzeResult } from "./schemas/job-enrich-and-analyze"
import { buildBatchJobAnalysisPrompt } from "./prompts/batch-job-analysis"
import { batchJobAnalysisSchema } from "./schemas/batch-job-analysis"
import type { FullProfile, JobAnalysisResult, JobForPrompt } from "@/types"
import { extractJsonFromAiResponse } from "./json-extraction"
import { withAiLimits } from "./limiter"
import { isFreeOpenRouterModel } from "@/lib/services/openrouter-usage"
import { DEFAULT_OPENROUTER_MODEL } from "./providers/openrouter"

// Structured-output calls (JSON extraction/analysis) always run at a low,
// fixed temperature: they need to be parseable, not creative. The user's
// Temperature setting only applies to free-form writing (CVs, cover
// letters) via generate().
export const STRUCTURED_TEMPERATURE = 0.2

export type AiSettings = Pick<
  UserSettings,
  | "defaultAiProvider"
  | "openrouterModel"
  | "ollamaBaseUrl"
  | "ollamaModel"
  | "localAiBaseUrl"
  | "localAiModel"
  | "temperature"
>

const DEFAULT_AI_SETTINGS: AiSettings = {
  defaultAiProvider: "openrouter",
  openrouterModel: null,
  ollamaBaseUrl: null,
  ollamaModel: null,
  localAiBaseUrl: null,
  localAiModel: null,
  temperature: 0.7,
}

export class AiService {
  private primaryProvider: AiProvider
  private creativeTemperature: number
  private isFreeModel = false

  constructor(settings: AiSettings) {
    const providerName = settings.defaultAiProvider ?? "openrouter"
    this.creativeTemperature = settings.temperature ?? 0.7

    if (providerName === "ollama") {
      this.primaryProvider = new OllamaProvider(
        settings.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || undefined,
        settings.ollamaModel || process.env.OLLAMA_MODEL || undefined
      )
    } else if (providerName === LOCAL_AI_PROVIDER) {
      this.primaryProvider = new LocalAiLabProvider(settings.localAiBaseUrl, settings.localAiModel)
    } else {
      // The API key is intentionally environment-only, not stored via
      // Settings — set OPENROUTER_API_KEY in your deployment environment.
      const apiKey = process.env.OPENROUTER_API_KEY
      if (!apiKey) {
        throw new Error(
          "OpenRouter is selected as your AI provider (in Settings), but OPENROUTER_API_KEY is not set in the environment."
        )
      }
      const model = settings.openrouterModel || process.env.OPENROUTER_MODEL || undefined
      this.primaryProvider = new OpenRouterProvider(apiKey, model)
      this.isFreeModel = isFreeOpenRouterModel(model || DEFAULT_OPENROUTER_MODEL)
    }
  }

  get providerName(): string {
    return this.primaryProvider.name
  }

  private async callProvider(
    prompt: string,
    systemPrompt: string | undefined,
    temperature: number,
    maxTokens = 8192,
    json = true
  ): Promise<string> {
    const run = () =>
      withAiLimits(this.primaryProvider.name, this.isFreeModel, () =>
        this.primaryProvider.generate(prompt, { systemPrompt, temperature, maxTokens, json })
      )
    try {
      try {
        return await run()
      } catch (error) {
        // A rate-limit (429) is usually transient on the free tier: wait for
        // the per-minute window to roll over and try once more.
        if (error instanceof Error && error.message.includes("(429)")) {
          console.warn(`[AI:${this.primaryProvider.name}] Rate limited — retrying once in 20s`)
          await new Promise((resolve) => setTimeout(resolve, 20_000))
          return await run()
        }
        throw error
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error"
      throw new Error(`${this.primaryProvider.name} request failed: ${message}`)
    }
  }

  // Raw prompt for structured (JSON) output — low temperature by default.
  async generateRaw(
    prompt: string,
    systemPrompt?: string,
    temperature: number = STRUCTURED_TEMPERATURE,
    maxTokens?: number
  ): Promise<string> {
    return this.callProvider(prompt, systemPrompt, temperature, maxTokens)
  }

  // Plain text. Every other request is held to JSON, which spoils an answer
  // that isn't meant to be.
  async generateText(prompt: string, systemPrompt?: string): Promise<string> {
    return this.callProvider(prompt, systemPrompt, STRUCTURED_TEMPERATURE, undefined, false)
  }

  // Free-form writing (CV / cover-letter content) at the user's configured
  // temperature. Also satisfies the { generate(prompt) } adapter shape the
  // LaTeX builder expects.
  async generate(prompt: string, systemPrompt?: string): Promise<string> {
    return this.callProvider(prompt, systemPrompt, this.creativeTemperature)
  }

  async enrichAndAnalyzeJob(pageText: string, profile: FullProfile, originalKnown = false): Promise<JobEnrichAndAnalyzeResult> {
    const response = await this.callProvider(
      buildJobEnrichAndAnalyzePrompt(pageText, profile, originalKnown),
      "You are an expert at parsing job postings and analyzing candidate fit. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning, no commentary.",
      STRUCTURED_TEMPERATURE
    )
    return jobEnrichAndAnalyzeSchema.parse(JSON.parse(extractJsonFromAiResponse(response)))
  }

  async analyzeJobFit(job: JobForPrompt, profile: FullProfile): Promise<JobAnalysisResult> {
    const response = await this.callProvider(
      buildJobAnalysisPrompt(job, profile),
      "You are an expert career advisor. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning.",
      STRUCTURED_TEMPERATURE
    )
    return jobAnalysisSchema.parse(JSON.parse(extractJsonFromAiResponse(response)))
  }

  // Analyzes multiple jobs against one profile in a single AI call. Keep
  // batches small (3-4 jobs): a larger batch risks context-length issues
  // (especially on local Ollama models) and makes one malformed job harder
  // to isolate from the rest.
  async analyzeBatch(
    jobs: Array<{ id: string; title: string; company: string; description: string; requirements: string[] }>,
    profile: FullProfile
  ): Promise<Map<string, JobAnalysisResult>> {
    const response = await this.callProvider(
      buildBatchJobAnalysisPrompt(jobs, profile),
      "You are an expert career advisor analyzing multiple jobs at once. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning, no commentary.",
      STRUCTURED_TEMPERATURE
    )
    const parsed = batchJobAnalysisSchema.parse(JSON.parse(extractJsonFromAiResponse(response)))

    const byId = new Map<string, JobAnalysisResult>()
    for (const result of parsed.results) {
      if (!result.jobId) continue
      const { jobId, ...analysis } = result
      byId.set(jobId, analysis)
    }
    return byId
  }
}

export interface AiServiceResult {
  ai: AiService | null
  // Why no AI is available, phrased for the user. Set whenever ai is null.
  reason?: string
  settings: UserSettings | null
}

// Single place that decides whether AI is available and builds the
// service — previously this check was copy-pasted (with small differences)
// across half a dozen routes. A missing settings row is fine: defaults are
// used (OpenRouter + env key), so AI works on a fresh install too.
export async function getAiService(): Promise<AiServiceResult> {
  const settings = await db.userSettings.findFirst()
  try {
    return { ai: new AiService(settings ?? DEFAULT_AI_SETTINGS), settings }
  } catch (err) {
    return {
      ai: null,
      settings,
      reason:
        err instanceof Error
          ? `${err.message} Select a provider in Settings, and make sure OPENROUTER_API_KEY is set (or the local model server is reachable).`
          : "No AI provider configured.",
    }
  }
}
