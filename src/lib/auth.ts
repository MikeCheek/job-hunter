import { createHmac, timingSafeEqual } from "crypto"

// Minimal single-user authentication: one shared password, set via the
// APP_PASSWORD environment variable. The session cookie holds an HMAC
// derived from that password, so changing the password invalidates every
// existing session automatically and nothing needs to be stored server-side.
//
// If APP_PASSWORD is not set, auth is disabled. That's only reasonable when
// the app is reachable from your own machine alone, which is what the
// 127.0.0.1 port bindings in docker-compose.yml enforce.

export const SESSION_COOKIE = "jf_session"
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30

export function getAppPassword(): string | null {
  const password = process.env.APP_PASSWORD
  return password && password.length > 0 ? password : null
}

export function isAuthEnabled(): boolean {
  return getAppPassword() !== null
}

export function sessionTokenFor(password: string): string {
  return createHmac("sha256", password).update("jobfinder-session-v1").digest("hex")
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export function isValidSessionToken(token: string | undefined): boolean {
  const password = getAppPassword()
  if (!password) return true
  if (!token) return false
  return safeEqual(token, sessionTokenFor(password))
}

export function isCorrectPassword(candidate: unknown): boolean {
  const password = getAppPassword()
  if (!password || typeof candidate !== "string") return false
  return safeEqual(sessionTokenFor(candidate), sessionTokenFor(password))
}
