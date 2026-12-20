import { createServer, type IncomingMessage, type Server, type ServerResponse } from "http"
import type { AddressInfo } from "net"
import { afterEach, describe, expect, it, vi } from "vitest"
import { extractJsonFromAiResponse, stripReasoning } from "@/lib/ai/json-extraction"
import { withAiLimits } from "@/lib/ai/limiter"
import { LocalAiLabProvider, getLocalAiStatus, normalizeLocalAiUrl } from "@/lib/ai/providers/local-ai-lab"

describe("normalizeLocalAiUrl", () => {
  it.each([
    ["http://localhost:3500/v1", false, "http://127.0.0.1:3500/v1"],
    ["localhost:3500/", false, "http://127.0.0.1:3500/v1"],
    ["http://host.docker.internal:3500/v1", false, "http://127.0.0.1:3500/v1"],
    ["http://localhost:3500", true, "http://host.docker.internal:3500/v1"],
    ["http://127.0.0.1:3500/v1/", true, "http://host.docker.internal:3500/v1"],
    ["http://192.168.1.5:8080/v1", true, "http://192.168.1.5:8080/v1"],
    ["http://localhost.example.com/v1", true, "http://localhost.example.com/v1"],
  ])("%s (docker: %s) → %s", (url, inDocker, expected) => {
    expect(normalizeLocalAiUrl(url, inDocker)).toBe(expected)
  })
})

describe("reasoning models", () => {
  it("ignores braces inside the reasoning", () => {
    const text = '<think>maybe {"a": 0}?</think>\n{"a": 1}'
    expect(JSON.parse(extractJsonFromAiResponse(text))).toEqual({ a: 1 })
  })

  it("handles a missing opening tag", () => {
    expect(stripReasoning('so {x}\n</think>{"a":1}')).toBe('{"a":1}')
  })
})

describe("LocalAiLabProvider", () => {
  let server: Server | undefined
  afterEach(() => {
    server?.close()
    server = undefined
    vi.restoreAllMocks()
  })

  type Body = { max_tokens: number; response_format?: unknown; stream: boolean }

  // A stand-in for the Lab; `complete` answers the chat requests.
  async function startLab(
    complete: (res: ServerResponse, body: Body, attempt: number) => void,
    { running = true, ctxSize = 12800 } = {}
  ) {
    vi.spyOn(console, "log").mockImplementation(() => {})
    vi.spyOn(console, "warn").mockImplementation(() => {})
    let attempt = 0
    server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const json = (status: number, data: unknown) => {
        res.writeHead(status, { "Content-Type": "application/json" })
        res.end(JSON.stringify(data))
      }
      if (req.url === "/api/status") return json(200, { llm: { config: running ? { ctxSize } : null } })
      if (req.url === "/v1/models") {
        return running ? json(200, { data: [{ id: "qwen" }] }) : json(409, { error: "Start the language model first" })
      }
      let raw = ""
      for await (const chunk of req) raw += chunk
      complete(res, JSON.parse(raw), ++attempt)
    })
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve))
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`
  }

  const sse = (res: ServerResponse, ...events: unknown[]) => {
    res.writeHead(200, { "Content-Type": "text/event-stream" })
    res.end(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n")
  }
  const text = (content: string) => ({ choices: [{ delta: { content } }] })
  const finish = (finish_reason: string) => ({ choices: [{ delta: {}, finish_reason }] })

  it("joins the streamed answer and drops the reasoning", async () => {
    const url = await startLab((res) =>
      sse(res, { choices: [{ delta: { reasoning_content: "hmm" } }] }, text('{"città":'), text("1}"), finish("stop"))
    )
    expect(await new LocalAiLabProvider(url).generate("hi")).toBe('{"città":1}')
  })

  it("fits the answer to what the prompt leaves free, and asks for JSON", async () => {
    let body: Body | undefined
    const url = await startLab((res, b) => {
      body = b
      sse(res, text("{}"), finish("stop"))
    })
    await new LocalAiLabProvider(url).generate("x".repeat(18_000), { maxTokens: 16_384, json: true })
    expect(body).toMatchObject({ max_tokens: 12_800 - 6_000, stream: true, response_format: { type: "json_object" } })
  })

  it("retries once when the shared context is full", async () => {
    const url = await startLab((res, _body, attempt) =>
      attempt === 1
        ? sse(res, { error: { message: "Context size has been exceeded." } })
        : sse(res, text("ok"), finish("stop"))
    )
    expect(await new LocalAiLabProvider(url).generate("hi")).toBe("ok")
  })

  it("explains a cut-off answer instead of returning half of it", async () => {
    const url = await startLab((res) => sse(res, text('{"a":'), finish("length")))
    await expect(new LocalAiLabProvider(url).generate("hi")).rejects.toThrow(/ran out of room/)
  })

  it("explains a prompt that is too long, without retrying", async () => {
    let attempts = 0
    const url = await startLab((res) => {
      attempts++
      res.writeHead(400, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ error: { message: "request (20000 tokens) exceeds the available context size (12800 tokens)" } }))
    })
    await expect(new LocalAiLabProvider(url).generate("hi")).rejects.toThrow(/too long for the local model/)
    expect(attempts).toBe(1)
  })

  it("passes on the Lab's own error", async () => {
    const url = await startLab((res) => {
      res.writeHead(503, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ error: "The language model didn't start" }))
    })
    await expect(new LocalAiLabProvider(url).generate("hi")).rejects.toThrow(/503.*didn't start/)
  })

  it("tells a stopped model from an unreachable server", async () => {
    const url = await startLab(() => {}, { running: false })
    expect(await getLocalAiStatus(url)).toMatchObject({ reachable: true, modelRunning: false })
  })

  it("says when nothing is listening", async () => {
    const url = await startLab(() => {})
    await new Promise((resolve) => server!.close(resolve))
    expect(await getLocalAiStatus(url)).toMatchObject({ reachable: false, error: expect.stringContaining("refused") })
  })

  it("runs one request at a time, newcomers included", async () => {
    let active = 0
    let maxActive = 0
    const task = () =>
      withAiLimits("local-ai-lab", false, async () => {
        maxActive = Math.max(maxActive, ++active)
        await new Promise((resolve) => setTimeout(resolve, 5))
        active--
      })
    await Promise.all([task().then(task), task().then(task), task()])
    expect(maxActive).toBe(1)
  })
})
