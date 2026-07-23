import { NextResponse } from "next/server"
import axios from "axios"

// OpenRouter's free-model lineup rotates frequently (models get added,
// retired, or moved to paid tier without notice) — a hardcoded list here
// is exactly what caused the 404s this route exists to prevent. This
// endpoint doesn't need the user's API key; OpenRouter's /models listing
// is public.
export async function GET() {
  try {
    const response = await axios.get("https://openrouter.ai/api/v1/models", { timeout: 15000 })
    const models: any[] = response.data?.data || []

    const freeModels = models
      .filter((m) => {
        const isFree = m.pricing?.prompt === "0" && m.pricing?.completion === "0"
        if (!isFree) return false
        // Exclude models that are about to expire, and non-general-purpose
        // ones (content-safety/moderation guardrail models, image-only
        // models) that would produce poor or unusable results for this
        // app's text-generation prompts.
        if (m.expiration_date) return false
        if (/safety|moderation|guard/i.test(m.id)) return false
        if (m.architecture?.output_modalities && !m.architecture.output_modalities.includes("text")) return false
        return true
      })
      .map((m) => ({
        id: m.id as string,
        name: m.name as string,
        contextLength: m.context_length as number,
      }))
      .sort((a, b) => (b.contextLength || 0) - (a.contextLength || 0))

    return NextResponse.json({ models: freeModels })
  } catch (error) {
    console.error("Failed to fetch OpenRouter model list:", error)
    return NextResponse.json({ error: "Failed to fetch model list", models: [] }, { status: 502 })
  }
}
