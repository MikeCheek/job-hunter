import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, isAuthEnabled, isValidSessionToken } from "@/lib/auth"

const PUBLIC_PATHS = [
  "/login", "/api/auth/login", "/api/auth/logout",
  // What a browser needs to install the app. Nothing personal in them.
  "/manifest.webmanifest", "/sw.js", "/icon.svg", "/apple-icon.png", "/icon-192.png", "/icon-512.png", "/icon-maskable.png",
]

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // CSRF guard: a state-changing request that carries an Origin header must
  // come from this same app. Without this, any website you visit could POST
  // to http://localhost:3000/api/... from your browser (a text/plain body is
  // still parsed by req.json()). Applies even when no password is set.
  if (!SAFE_METHODS.has(request.method)) {
    const origin = request.headers.get("origin")
    if (origin) {
      let originHost: string | null = null
      try {
        originHost = new URL(origin).host
      } catch {
        originHost = null
      }
      const host = request.headers.get("x-forwarded-host") || request.headers.get("host")
      if (!originHost || originHost !== host) {
        return NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 })
      }
    }
  }

  if (!isAuthEnabled()) return NextResponse.next()
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next()

  const token = request.cookies.get(SESSION_COOKIE)?.value
  if (isValidSessionToken(token)) return NextResponse.next()

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  }

  const loginUrl = new URL("/login", request.url)
  loginUrl.searchParams.set("next", pathname + search)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
