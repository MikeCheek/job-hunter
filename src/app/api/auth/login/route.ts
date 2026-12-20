import { NextRequest, NextResponse } from "next/server"
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  getAppPassword,
  isCorrectPassword,
  sessionTokenFor,
} from "@/lib/auth"

export async function POST(req: NextRequest) {
  const password = getAppPassword()
  if (!password) {
    return NextResponse.json({ ok: true, authDisabled: true })
  }

  const body = await req.json().catch(() => ({}))
  if (!isCorrectPassword(body?.password)) {
    // Small fixed delay to slow down brute-force attempts.
    await new Promise((resolve) => setTimeout(resolve, 500))
    return NextResponse.json({ error: "Wrong password" }, { status: 401 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, sessionTokenFor(password), {
    httpOnly: true,
    sameSite: "lax",
    // Behind Tailscale or another proxy, the app itself is reached over HTTP.
    secure: (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol).startsWith("https"),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  })
  return res
}
