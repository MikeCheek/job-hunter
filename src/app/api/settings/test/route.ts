import { NextRequest, NextResponse } from "next/server"
import axios from "axios"
import { recordFreeModelRequest, isFreeOpenRouterModel } from "@/lib/services/openrouter-usage"
import { DEFAULT_OPENROUTER_MODEL } from "@/lib/ai/providers/openrouter"
import { LOCAL_AI_PROVIDER, getLocalAiStatus, resolveLocalAiUrl } from "@/lib/ai/providers/local-ai-lab"

function describeAxiosError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (error.response) {
      const apiMessage =
        error.response.data?.error?.message ||
        error.response.data?.error ||
        (typeof error.response.data === "string" ? error.response.data : null)
      return `${error.response.status} ${error.response.statusText}${apiMessage ? `: ${apiMessage}` : ""}`
    }
    if (error.code === "ECONNREFUSED") {
      return "Connection refused — is the server running and reachable at that address?"
    }
    if (error.code === "ECONNABORTED") {
      return "Request timed out"
    }
    return error.message
  }
  return error instanceof Error ? error.message : fallback
}

export async function POST(req: NextRequest) {
  try {
    const { provider, config } = await req.json()

    if (provider === "openrouter") {
      const apiKey = process.env.OPENROUTER_API_KEY
      if (!apiKey) {
        return NextResponse.json(
          { error: "OPENROUTER_API_KEY is not set in the environment" },
          { status: 400 }
        )
      }
      const model = config?.model || process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL

      try {
        const response = await axios.post(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            model,
            messages: [{ role: "user", content: "Say ok" }],
            max_tokens: 5,
          },
          {
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "HTTP-Referer": "http://localhost:3000",
              "X-Title": "JobFinder",
              "Content-Type": "application/json",
            },
            timeout: 15000,
          }
        )
        // The test ping counts against the free-tier daily cap too.
        if (isFreeOpenRouterModel(model)) recordFreeModelRequest().catch(() => {})
        if (!response.data?.choices?.[0]?.message) {
          return NextResponse.json(
            { error: "OpenRouter responded but returned no completion — check the model ID" },
            { status: 400 }
          )
        }
        return NextResponse.json({ success: true })
      } catch (err) {
        return NextResponse.json(
          { error: `OpenRouter request failed: ${describeAxiosError(err, "Unknown error")}` },
          { status: 400 }
        )
      }
    }

    if (provider === "ollama") {
      const baseUrl = config?.baseUrl || process.env.OLLAMA_BASE_URL || "http://localhost:11434"
      try {
        const response = await axios.get(`${baseUrl}/api/tags`, { timeout: 10000 })
        const models: Array<{ name: string }> = response.data?.models || []
        const wantedModel = config?.model || process.env.OLLAMA_MODEL
        if (wantedModel && models.length > 0 && !models.some((m) => m.name === wantedModel)) {
          return NextResponse.json(
            {
              error: `Ollama is reachable, but model "${wantedModel}" isn't pulled. Available: ${models.map((m) => m.name).join(", ") || "none"}. Run "ollama pull ${wantedModel}".`,
            },
            { status: 400 }
          )
        }
        return NextResponse.json({ success: true })
      } catch (err) {
        const isLoopback = /^(https?:\/\/)?(127\.0\.0\.1|localhost)([:/]|$)/i.test(baseUrl)
        if (axios.isAxiosError(err) && err.code === "ECONNREFUSED" && isLoopback) {
          return NextResponse.json(
            {
              error: `Cannot reach Ollama at ${baseUrl} — connection refused. This URL working in your browser doesn't mean it works from here: if this app is running in Docker, "127.0.0.1"/"localhost" inside the app's own container refers to that container itself, not your host machine or a sibling Ollama container. Use the Docker Compose service name instead — "http://ollama:11434" for the bundled Ollama service — or leave the Base URL field empty to use OLLAMA_BASE_URL from the environment, which is already set correctly for the bundled setup.`,
            },
            { status: 400 }
          )
        }
        return NextResponse.json(
          { error: `Ollama request failed: ${describeAxiosError(err, "Unknown error")}` },
          { status: 400 }
        )
      }
    }

    if (provider === LOCAL_AI_PROVIDER) {
      const baseUrl = resolveLocalAiUrl(config?.baseUrl)
      const status = await getLocalAiStatus(baseUrl)
      if (!status.reachable) {
        return NextResponse.json({ error: `Cannot use Local AI Lab at ${baseUrl}: ${status.error}` }, { status: 400 })
      }
      if (!status.modelRunning) {
        return NextResponse.json({
          success: true,
          message: "Local AI Lab is reachable. Its model is stopped and will start with the first request, which takes a minute or more.",
        })
      }
      const wantedModel = config?.model || process.env.LOCAL_AI_MODEL
      if (wantedModel && status.models.length > 1 && !status.models.includes(wantedModel)) {
        return NextResponse.json(
          { error: `The server is reachable, but has no model "${wantedModel}". Available: ${status.models.join(", ")}.` },
          { status: 400 }
        )
      }
      return NextResponse.json({
        success: true,
        message: `Local AI Lab is running ${status.models[0] ?? "a model"}${status.contextWindow ? ` with a ${status.contextWindow.toLocaleString("en-US")}-token context` : ""}.`,
      })
    }

    return NextResponse.json({ error: "Unknown provider" }, { status: 400 })
  } catch {
    return NextResponse.json({ error: "Connection test failed" }, { status: 400 })
  }
}
