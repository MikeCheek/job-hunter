import { existsSync } from "fs"
import type { Readable } from "stream"
import http from "http"
import https from "https"
import axios from "axios"
import type { AiProvider, AiProviderGenerateOptions } from "./types"
import { truncateForLog, truncateMessagesForLog } from "../log-utils"
import { stripReasoning } from "../json-extraction"

// Local AI Lab: a llama.cpp server on this computer with an OpenAI-compatible
// API. Any other server that speaks the same API (llama-server, LM Studio,
// vLLM) works here too; only the status page is specific to the Lab.

export const LOCAL_AI_PROVIDER = "local-ai-lab"
export const DEFAULT_LOCAL_AI_BASE_URL = "http://localhost:3500/v1"

// Assumed when the server doesn't report its context window.
const DEFAULT_CONTEXT_WINDOW = 8192
// Always leave room for at least this much answer.
const MIN_OUTPUT_TOKENS = 1024
// Deliberately low (English is closer to 4), so the answer budget is never
// overestimated for JSON, LaTeX or non-English text.
const CHARS_PER_TOKEN = 3

// Includes the time the Lab needs to load a stopped model (up to 5 minutes).
const REQUEST_TIMEOUT_MS = 15 * 60 * 1000
const STATUS_TIMEOUT_MS = 5000
const CONTEXT_CACHE_MS = 60_000
const RETRY_DELAY_MS = 1500

// The server's one memory for all requests is full, because another program is
// using it too. Temporary, unlike a single prompt that is too long.
const SHARED_CONTEXT_FULL = /context size has been exceeded/i
const PROMPT_TOO_LONG = /exceeds? the available context size|maximum context length|exceed_context_size/i

// Accepts the address with or without /v1, and translates between "this
// computer" as seen from a container and as seen from the host: inside Docker,
// localhost is the container itself; outside, host.docker.internal may not
// resolve (and "localhost" can resolve to IPv6, where the Lab isn't listening).
export function normalizeLocalAiUrl(url: string, inDocker: boolean = existsSync("/.dockerenv")): string {
  let base = url.trim().replace(/\/+$/, "")
  if (!/^https?:\/\//i.test(base)) base = `http://${base}`
  if (!/\/v\d+$/i.test(base)) base = `${base}/v1`
  return inDocker
    ? base.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/])/i, "$1host.docker.internal")
    : base.replace(/^(https?:\/\/)(localhost|host\.docker\.internal)(?=[:/])/i, "$1127.0.0.1")
}

export function resolveLocalAiUrl(configured?: string | null): string {
  return normalizeLocalAiUrl(configured || process.env.LOCAL_AI_BASE_URL || DEFAULT_LOCAL_AI_BASE_URL)
}

function authHeaders(): Record<string, string> {
  const key = process.env.LOCAL_AI_API_KEY
  return key ? { Authorization: `Bearer ${key}` } : {}
}

function positiveInt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 256 ? Math.floor(value) : null
}

export interface LocalAiStatus {
  reachable: boolean
  // False when the Lab is up but its model is stopped; the next request starts it.
  modelRunning: boolean
  models: string[]
  contextWindow: number | null
  error?: string
}

interface ModelEntry {
  id?: string
  max_model_len?: number
  max_context_length?: number
  context_length?: number
  meta?: { n_ctx?: number }
}

// Never throws. Only reads, so it doesn't start a stopped model.
export async function getLocalAiStatus(baseUrl: string): Promise<LocalAiStatus> {
  const get = (url: string) =>
    axios.get(url, { timeout: STATUS_TIMEOUT_MS, headers: authHeaders(), validateStatus: () => true })
  const root = baseUrl.replace(/\/v\d+$/i, "")
  try {
    const [models, lab] = await Promise.all([get(`${baseUrl}/models`), get(`${root}/api/status`).catch(() => null)])
    const labContext = positiveInt(lab?.data?.llm?.config?.ctxSize)

    if (models.status === 409) {
      return { reachable: true, modelRunning: false, models: [], contextWindow: labContext }
    }
    if (models.status !== 200 || !Array.isArray(models.data?.data)) {
      return {
        reachable: false,
        modelRunning: false,
        models: [],
        contextWindow: null,
        error: describeErrorBody(models.data) || `unexpected answer (HTTP ${models.status})`,
      }
    }
    const entries: ModelEntry[] = models.data.data
    const first = entries[0]
    return {
      reachable: true,
      modelRunning: true,
      models: entries.map((m) => m.id).filter((id): id is string => Boolean(id)),
      contextWindow:
        labContext ??
        positiveInt(first?.max_model_len) ??
        positiveInt(first?.max_context_length) ??
        positiveInt(first?.context_length) ??
        positiveInt(first?.meta?.n_ctx),
    }
  } catch (err) {
    return { reachable: false, modelRunning: false, models: [], contextWindow: null, error: describeConnectionError(err) }
  }
}

function describeConnectionError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (err.code === "ECONNREFUSED") return "connection refused; is Local AI Lab running?"
    if (err.code === "ENOTFOUND" || err.code === "EAI_AGAIN") return "that address doesn't exist"
    if (err.code === "ECONNABORTED" || err.code === "ETIMEDOUT" || err.code === "ERR_CANCELED") return "no answer in time"
    return err.message || err.code || "connection failed"
  }
  return err instanceof Error ? err.message : "connection failed"
}

// The Lab answers {error: "text"}, llama.cpp {error: {message: "text"}}.
function describeErrorBody(body: unknown): string {
  const error = (body as { error?: unknown } | null)?.error
  if (typeof error === "string") return error
  const message = (error as { message?: unknown } | null)?.message
  return typeof message === "string" ? message : ""
}

interface Completion {
  content: string
  finishReason: string | null
}

async function readText(stream: Readable): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString("utf-8")
}

// Collects a server-sent-events stream into the whole answer. Reasoning sent
// in its own field (reasoning_content) is dropped.
export async function readCompletionStream(stream: AsyncIterable<Buffer | string>): Promise<Completion> {
  const decoder = new TextDecoder()
  const result: Completion = { content: "", finishReason: null }
  let pending = ""

  const readLine = (line: string) => {
    const match = line.match(/^(?:data|error):\s*(.*)$/)
    if (!match || !match[1] || match[1] === "[DONE]") return
    let event
    try {
      event = JSON.parse(match[1])
    } catch {
      return
    }
    const error = describeErrorBody(event) || (line.startsWith("error:") ? event?.message : "")
    if (error) throw new Error(error)
    const choice = event?.choices?.[0]
    if (typeof choice?.delta?.content === "string") result.content += choice.delta.content
    if (choice?.finish_reason) result.finishReason = choice.finish_reason
  }

  for await (const chunk of stream) {
    pending += typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true })
    const lines = pending.split(/\r?\n/)
    pending = lines.pop() ?? ""
    lines.forEach(readLine)
  }
  if (pending) readLine(pending)
  return result
}

const contextCache = new Map<string, { at: number; tokens: number }>()

export class LocalAiLabProvider implements AiProvider {
  name = LOCAL_AI_PROVIDER
  private baseUrl: string
  private model: string

  constructor(baseUrl?: string | null, model?: string | null) {
    this.baseUrl = resolveLocalAiUrl(baseUrl)
    // The Lab runs one model at a time and answers with it whatever name is
    // sent, so the name only matters for servers that hold several.
    this.model = model || process.env.LOCAL_AI_MODEL || "local"
  }

  private async contextWindow(): Promise<number> {
    const cached = contextCache.get(this.baseUrl)
    if (cached && Date.now() - cached.at < CONTEXT_CACHE_MS) return cached.tokens
    const { contextWindow, modelRunning } = await getLocalAiStatus(this.baseUrl)
    // Not cached while the model is stopped: it may start with other settings.
    if (contextWindow && modelRunning) contextCache.set(this.baseUrl, { at: Date.now(), tokens: contextWindow })
    return contextWindow ?? DEFAULT_CONTEXT_WINDOW
  }

  async generate(prompt: string, options?: AiProviderGenerateOptions): Promise<string> {
    const messages: Array<{ role: string; content: string }> = []
    if (options?.systemPrompt) messages.push({ role: "system", content: options.systemPrompt })
    messages.push({ role: "user", content: prompt })

    // The prompt and the answer share the context window, which is far smaller
    // than a cloud model's: ask for what's left, not a fixed amount.
    const promptTokens = Math.ceil(messages.reduce((n, m) => n + m.content.length, 0) / CHARS_PER_TOKEN)
    const room = (await this.contextWindow()) - promptTokens
    const maxTokens = Math.max(MIN_OUTPUT_TOKENS, Math.min(options?.maxTokens ?? 8192, room))

    const requestBody = {
      model: this.model,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: maxTokens,
      // Streamed even though the whole answer is needed at once: the Lab (like
      // most proxies) drops a request that sends nothing for five minutes.
      stream: true,
      // Constrains the output to valid JSON.
      ...(options?.json && { response_format: { type: "json_object" } }),
      // Qwen3-style models otherwise reason at length before each answer.
      // Ignored by models without this switch.
      chat_template_kwargs: { enable_thinking: false },
    }

    console.log(
      `[AI:${this.name}] POST ${this.baseUrl}/chat/completions`,
      JSON.stringify({ ...requestBody, messages: truncateMessagesForLog(messages) }, null, 2)
    )

    let completion: Completion
    try {
      completion = await this.send(requestBody)
    } catch (err) {
      if (!(err instanceof Error) || !SHARED_CONTEXT_FULL.test(err.message)) throw err
      console.warn(`[AI:${this.name}] The server's context is full, retrying once`)
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
      completion = await this.send(requestBody)
    }

    if (completion.finishReason === "length") {
      throw new Error(
        `The local model ran out of room before finishing its answer (${maxTokens} tokens). Start it with a larger context size in Local AI Lab, or use another provider for this request.`
      )
    }
    const content = stripReasoning(completion.content)
    if (!content) throw new Error("The local model returned an empty answer")

    console.log(`[AI:${this.name}] Response:`, truncateForLog(content))
    return content
  }

  private async send(body: object): Promise<Completion> {
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    let response
    try {
      response = await axios.post<Readable>(`${this.baseUrl}/chat/completions`, body, {
        // A fresh connection each time: the server drops idle ones, and a
        // request sent on one at that moment fails with "socket hang up".
        httpAgent: new http.Agent({ keepAlive: false }),
        httpsAgent: new https.Agent({ keepAlive: false }),
        headers: { "Content-Type": "application/json", ...authHeaders() },
        responseType: "stream",
        signal,
        validateStatus: () => true,
      })
    } catch (err) {
      throw new Error(`Cannot reach Local AI Lab at ${this.baseUrl}: ${describeConnectionError(err)}`)
    }

    if (response.status !== 200) {
      const text = await readText(response.data)
      let detail = ""
      try {
        detail = describeErrorBody(JSON.parse(text))
      } catch {
        // Not JSON: an error page, reported by its status alone.
      }
      if (PROMPT_TOO_LONG.test(detail)) {
        throw new Error(
          `This request is too long for the local model (${detail}). Start it with a larger context size in Local AI Lab, or use another provider for this request.`
        )
      }
      throw new Error(`Local AI Lab answered with an error (${response.status})${detail ? `: ${detail}` : ""}`)
    }

    try {
      return await readCompletionStream(response.data)
    } catch (err) {
      if (signal.aborted) {
        throw new Error(`The local model didn't finish within ${REQUEST_TIMEOUT_MS / 60_000} minutes`)
      }
      throw err
    }
  }

  async isAvailable(): Promise<boolean> {
    return (await getLocalAiStatus(this.baseUrl)).reachable
  }
}
