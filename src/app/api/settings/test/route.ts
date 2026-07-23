import { NextRequest, NextResponse } from "next/server"
import axios from "axios"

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
      const model = config?.model || process.env.OPENROUTER_MODEL || "nvidia/nemotron-3-ultra-550b-a55b:free"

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
        return NextResponse.json(
          { error: `Ollama request failed: ${describeAxiosError(err, "Unknown error")}` },
          { status: 400 }
        )
      }
    }

    return NextResponse.json({ error: "Unknown provider" }, { status: 400 })
  } catch (error) {
    return NextResponse.json({ error: "Connection test failed" }, { status: 400 })
  }
}
