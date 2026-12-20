import axios from "axios"
import type { AiProvider, AiProviderGenerateOptions } from "./types"
import { truncateForLog, truncateMessagesForLog } from "../log-utils"
import { recordFreeModelRequest, isFreeOpenRouterModel } from "@/lib/services/openrouter-usage"

export const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free"

export class OpenRouterProvider implements AiProvider {
  name = "openrouter"
  private apiKey: string
  private model: string

  constructor(apiKey: string, model?: string) {
    this.apiKey = apiKey
    this.model = model ?? DEFAULT_OPENROUTER_MODEL
  }

  async generate(prompt: string, options?: AiProviderGenerateOptions): Promise<string> {
    const messages: Array<{ role: string; content: string }> = []

    if (options?.systemPrompt) {
      messages.push({ role: "system", content: options.systemPrompt })
    }

    messages.push({ role: "user", content: prompt })

    const requestBody = {
      model: this.model,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens ?? 8192,
    }

    console.log(
      "[AI:openrouter] POST https://openrouter.ai/api/v1/chat/completions",
      JSON.stringify({ ...requestBody, messages: truncateMessagesForLog(messages) }, null, 2)
    )

    let response
    try {
      response = await axios.post(
        "https://openrouter.ai/api/v1/chat/completions",
        requestBody,
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "HTTP-Referer": "http://localhost:3000",
            "X-Title": "JobFinder",
            "Content-Type": "application/json",
          },
          timeout: 3 * 60 * 1000,
        }
      )
    } catch (err) {
      // A 429 still consumed a request against the free-tier daily cap.
      if (axios.isAxiosError(err) && err.response?.status === 429 && isFreeOpenRouterModel(this.model)) {
        recordFreeModelRequest().catch(() => {})
      }
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        throw new Error(
          `OpenRouter doesn't recognize the model "${this.model}" (404). This almost always means the model has been retired or renamed — OpenRouter's free-model lineup changes over time. Go to Settings and re-select your model from the current list, then save.`
        )
      }
      if (axios.isAxiosError(err) && err.response?.status === 429) {
        throw new Error(
          `OpenRouter rate limit hit (429) for model "${this.model}". Free-tier models typically allow only a few requests per minute — try again shortly, or reduce how many jobs are analyzed at once.`
        )
      }
      throw err
    }

    const choice = response.data?.choices?.[0]
    let content = choice?.message?.content

    // A router that selects between different underlying models (like
    // openrouter/free) can surface slightly different response shapes
    // depending on which model actually handled the request — check a
    // couple of known alternates before giving up entirely.
    if (!content && choice?.message?.refusal) {
      throw new Error(`OpenRouter model refused to respond: ${choice.message.refusal}`)
    }
    if (!content && typeof choice?.text === "string") {
      content = choice.text // legacy completion-style shape, seen from some models
    }

    if (!content) {
      // Genuinely empty — log enough of the actual response to diagnose
      // why next time, instead of a bare "no content" with nothing to go
      // on. finish_reason in particular distinguishes "the model ran out
      // of room to answer" (length) from "it just didn't answer".
      console.warn(
        "[AI:openrouter] Empty content in response:",
        JSON.stringify(
          {
            finish_reason: choice?.finish_reason,
            choicesCount: response.data?.choices?.length ?? 0,
            usage: response.data?.usage,
            model: response.data?.model,
          },
          null,
          2
        )
      )
      const hint =
        choice?.finish_reason === "length"
          ? " The model ran out of tokens before producing any output — try a smaller/simpler request, or a model with a larger context window."
          : ""
      throw new Error(`No content returned from OpenRouter (model: ${response.data?.model || this.model}).${hint}`)
    }

    console.log("[AI:openrouter] Response:", truncateForLog(content))

    if (isFreeOpenRouterModel(this.model)) {
      // Fire-and-forget — never let usage tracking delay or break the
      // actual response.
      recordFreeModelRequest().catch(() => {})
    }

    return content
  }

  async isAvailable(): Promise<boolean> {
    try {
      const response = await axios.post(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          model: this.model,
          messages: [{ role: "user", content: "Say ok" }],
          max_tokens: 5,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "HTTP-Referer": "http://localhost:3000",
            "X-Title": "JobFinder",
            "Content-Type": "application/json",
          },
          timeout: 15000,
        }
      )
      return response.status === 200
    } catch {
      return false
    }
  }
}
