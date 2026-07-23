import axios from "axios"
import type { AiProvider, AiProviderGenerateOptions } from "./types"
import { truncateForLog, truncateMessagesForLog } from "../log-utils"

export class OpenRouterProvider implements AiProvider {
  name = "openrouter"
  private apiKey: string
  private model: string

  constructor(apiKey: string, model?: string) {
    this.apiKey = apiKey
    this.model = model ?? "nvidia/nemotron-3-ultra-550b-a55b:free"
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
      max_tokens: options?.maxTokens ?? 4096,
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
        }
      )
    } catch (err) {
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

    const content = response.data?.choices?.[0]?.message?.content
    if (!content) {
      throw new Error("No content returned from OpenRouter")
    }

    console.log("[AI:openrouter] Response:", truncateForLog(content))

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
        }
      )
      return response.status === 200
    } catch {
      return false
    }
  }
}
