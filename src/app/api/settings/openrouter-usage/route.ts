import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import {
  getTodayFreeModelUsage,
  fetchOpenRouterKeyInfo,
  dailyFreeLimitFor,
  isFreeOpenRouterModel,
} from "@/lib/services/openrouter-usage"
import { DEFAULT_OPENROUTER_MODEL } from "@/lib/ai/providers/openrouter"

export async function GET() {
  try {
    const settings = await db.userSettings.findFirst()
    const provider = settings?.defaultAiProvider ?? "openrouter"
    const model = settings?.openrouterModel || process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL
    const apiKey = process.env.OPENROUTER_API_KEY

    const isFreeModel = provider === "openrouter" && isFreeOpenRouterModel(model)

    if (!isFreeModel || !apiKey) {
      // Not applicable — either not using OpenRouter, not a free model
      // (neither a :free-suffixed model nor the openrouter/free router),
      // or no key configured at all. The navbar simply won't show
      // anything in this case rather than a misleading indicator.
      return NextResponse.json({ applicable: false })
    }

    const [requestsToday, keyInfo] = await Promise.all([
      getTodayFreeModelUsage(),
      fetchOpenRouterKeyInfo(apiKey),
    ])

    const dailyLimit = dailyFreeLimitFor(keyInfo?.isFreeTier ?? true)
    const percentUsed = Math.min(1, requestsToday / dailyLimit)

    let level: "green" | "yellow" | "red" = "green"
    if (percentUsed >= 0.9) level = "red"
    else if (percentUsed >= 0.6) level = "yellow"

    return NextResponse.json({
      applicable: true,
      model,
      requestsToday,
      dailyLimit,
      percentUsed,
      level,
      perMinuteLimit: 20,
    })
  } catch {
    return NextResponse.json({ applicable: false })
  }
}
