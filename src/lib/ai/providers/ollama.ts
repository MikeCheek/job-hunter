import axios from "axios"
import type { AiProvider, AiProviderGenerateOptions } from "./types"
import { truncateForLog, truncateMessagesForLog } from "../log-utils"

export class OllamaProvider implements AiProvider {
  name = "ollama"
  private baseUrl: string
  private model: string

  constructor(baseUrl?: string, model?: string) {
    this.baseUrl = baseUrl ?? "http://localhost:11434"
    this.model = model ?? "llama3.1"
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
      stream: false,
      options: {
        temperature: options?.temperature ?? 0.7,
        num_predict: options?.maxTokens ?? 4096,
      },
    }

    console.log(
      `[AI:ollama] POST ${this.baseUrl}/api/chat`,
      JSON.stringify({ ...requestBody, messages: truncateMessagesForLog(messages) }, null, 2)
    )

    let response
    try {
      response = await axios.post(`${this.baseUrl}/api/chat`, requestBody)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        // Ollama returns 404 from /api/chat specifically when the
        // requested model hasn't been pulled — not a routing error.
        const ollamaMessage = err.response?.data?.error
        throw new Error(
          `Ollama doesn't have the model "${this.model}" available (404)${ollamaMessage ? `: ${ollamaMessage}` : ""}. Pull it first — if running via docker-compose: "docker compose exec ollama ollama pull ${this.model}", or locally: "ollama pull ${this.model}".`
        )
      }
      throw err
    }

    const content = response.data?.message?.content
    if (!content) {
      throw new Error("No content returned from Ollama")
    }

    console.log("[AI:ollama] Response:", truncateForLog(content))

    return content
  }

  async isAvailable(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`)
      return response.status === 200
    } catch {
      return false
    }
  }
}
