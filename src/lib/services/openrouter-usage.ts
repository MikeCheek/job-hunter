import axios from "axios"
import { db } from "@/lib/db"

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10) // "YYYY-MM-DD"
}

// A model is "free" on OpenRouter in one of two ways: a specific model
// with the :free variant suffix (e.g. "meta-llama/llama-3.2-3b-instruct:free"),
// or the literal "openrouter/free" — their documented Free Models Router,
// which routes each request to whatever free model is available rather
// than a specific one. Both are genuinely free and count toward the same
// free-tier rate limits.
export function isFreeOpenRouterModel(model: string): boolean {
  return model === "openrouter/free" || model.endsWith(":free")
}

// Called by the OpenRouter provider itself after any successful call
// using a :free model — a single hook point so every call site benefits
// automatically without threading tracking through each one individually.
export async function recordFreeModelRequest(): Promise<void> {
  const date = todayUtc()
  try {
    await db.openRouterUsage.upsert({
      where: { date },
      create: { date, requestCount: 1 },
      update: { requestCount: { increment: 1 } },
    })
  } catch (err) {
    // Never let usage tracking itself break an actual AI call.
    console.warn("[openrouter-usage] Failed to record usage:", err instanceof Error ? err.message : err)
  }
}

export async function getTodayFreeModelUsage(): Promise<number> {
  const date = todayUtc()
  const row = await db.openRouterUsage.findUnique({ where: { date } })
  return row?.requestCount ?? 0
}

export interface OpenRouterKeyInfo {
  isFreeTier: boolean
  limitRemaining: number | null
}

// GET /api/v1/key — OpenRouter's own endpoint for checking account/key
// status. Note it reports CREDIT usage, not a "free requests used today"
// counter (free-tier requests cost $0 and aren't reflected there at all),
// so this only supplies is_free_tier (which daily cap applies) — the
// actual free-model request count is tracked locally, above.
export async function fetchOpenRouterKeyInfo(apiKey: string): Promise<OpenRouterKeyInfo | null> {
  try {
    const response = await axios.get("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${apiKey}` },
      timeout: 10000,
    })
    const data = response.data?.data
    if (!data) return null
    return {
      isFreeTier: Boolean(data.is_free_tier),
      limitRemaining: typeof data.limit_remaining === "number" ? data.limit_remaining : null,
    }
  } catch (err) {
    console.warn("[openrouter-usage] Failed to fetch key info:", err instanceof Error ? err.message : err)
    return null
  }
}

// Free models: 20 requests/minute always. Daily cap is 50/day with no
// credits ever purchased, or 1000/day once at least 10 credits have been
// purchased. is_free_tier only tells us "has ever paid" vs not, which is
// the best signal available without a more granular field from OpenRouter
// — treated as the boundary between the two tiers.
export function dailyFreeLimitFor(isFreeTier: boolean): number {
  return isFreeTier ? 50 : 1000
}
