import axios from "axios"
import type { AiProvider, AiProviderGenerateOptions } from "./types"
import { truncateForLog, truncateMessagesForLog } from "../log-utils"

const MIN_CONTEXT = 8192
const DEFAULT_MAX_CONTEXT = 32768

// Ollama gives a model a few thousand tokens of context unless told otherwise,
// and silently drops the start of a longer prompt: the instructions. Sizes go
// up in doublings because each new one makes Ollama load the model again.
export function contextSize(promptChars: number, maxTokens: number): number {
  const max = parseInt(process.env.OLLAMA_MAX_CONTEXT || "", 10) || DEFAULT_MAX_CONTEXT
  const promptTokens = Math.ceil(promptChars / 3)
  if (promptTokens >= max - 512) {
    throw new Error(`The text is too long for the model: about ${promptTokens} tokens, with a limit of ${max} (OLLAMA_MAX_CONTEXT).`)
  }
  // Answers are far shorter than the maximum allowed; half of it is plenty.
  const needed = promptTokens + Math.ceil(maxTokens / 2)
  let size = MIN_CONTEXT
  while (size < needed) size *= 2
  return Math.min(size, max)
}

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

    const maxTokens = options?.maxTokens ?? 8192
    const requestBody = {
      model: this.model,
      messages,
      stream: false,
      ...(options?.json && { format: "json" }),
      options: {
        temperature: options?.temperature ?? 0.7,
        num_predict: maxTokens,
        num_ctx: contextSize(messages.reduce((sum, m) => sum + m.content.length, 0), maxTokens),
      },
    }

    console.log(
      `[AI:ollama] POST ${this.baseUrl}/api/chat`,
      JSON.stringify({ ...requestBody, messages: truncateMessagesForLog(messages) }, null, 2)
    )

    let response
    try {
      // Local models can be slow on long prompts, but a request must never hang
      // forever (it would freeze a research task indefinitely).
      response = await axios.post(`${this.baseUrl}/api/chat`, requestBody, { timeout: 10 * 60 * 1000 })
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        // Ollama returns 404 from /api/chat specifically when the
        // requested model hasn't been pulled — not a routing error.
        const ollamaMessage = err.response?.data?.error
        throw new Error(
          `Ollama doesn't have the model "${this.model}" available (404)${ollamaMessage ? `: ${ollamaMessage}` : ""}. Pull it first — if running via docker-compose: "docker compose exec ollama ollama pull ${this.model}", or locally: "ollama pull ${this.model}".`
        )
      }
      const isLoopback = /^(https?:\/\/)?(127\.0\.0\.1|localhost)([:/]|$)/i.test(this.baseUrl)
      if (axios.isAxiosError(err) && err.code === "ECONNREFUSED" && isLoopback) {
        throw new Error(
          `Cannot reach Ollama at ${this.baseUrl} — connection refused. This URL working in your browser doesn't mean it works from here: if this app is running in Docker, "127.0.0.1"/"localhost" inside the app's own container refers to that container itself, not your host machine or a sibling Ollama container. Use the Docker Compose service name instead — "http://ollama:11434" for the bundled Ollama service — or leave the Base URL field empty in Settings to use OLLAMA_BASE_URL from the environment, which is already set correctly for the bundled setup.`
        )
      }
      throw err
    }

    if (response.data?.done_reason === "length") {
      throw new Error(
        `The answer from "${this.model}" was cut off because the text is too long for it. Raise OLLAMA_MAX_CONTEXT, or pick a model with a larger context.`
      )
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
      const response = await axios.get(`${this.baseUrl}/api/tags`, { timeout: 5000 })
      return response.status === 200
    } catch {
      return false
    }
  }
}
