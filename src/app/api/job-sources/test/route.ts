import { NextRequest, NextResponse } from "next/server"
import { testJobSourceUrl } from "@/lib/services/job-listings-fetch"

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json()
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "A URL is required" }, { status: 400 })
    }

    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return NextResponse.json({ error: "That doesn't look like a valid URL" }, { status: 400 })
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return NextResponse.json({ error: "URL must start with http:// or https://" }, { status: 400 })
    }

    const result = await testJobSourceUrl(url)
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to test this URL"
    return NextResponse.json({ ok: false, reason: message }, { status: 400 })
  }
}
