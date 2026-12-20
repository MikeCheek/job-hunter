import { afterEach, describe, expect, it } from "vitest"
import { assertPublicUrl, isPrivateIp, UnsafeUrlError } from "@/lib/net/safe-fetch"
import { NextRequest } from "next/server"
import manifest from "@/app/manifest"
import { POST as login } from "@/app/api/auth/login/route"
import { proxy } from "@/proxy"
import { isCorrectPassword, isValidSessionToken, sessionTokenFor } from "@/lib/auth"
import { decryptSecret, encryptSecret, isEncrypted } from "@/lib/secrets"
import { contentDisposition, resolvePdfFile } from "@/lib/services/pdf-storage"

const originalEnv = { ...process.env }
afterEach(() => {
  process.env = { ...originalEnv }
})

describe("isPrivateIp", () => {
  it.each([
    "127.0.0.1",
    "10.0.0.5",
    "172.16.3.4",
    "172.31.255.255",
    "192.168.1.10",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::ffff:127.0.0.1",
    "fd12:3456::1",
    "fe80::1",
  ])("treats %s as private", (ip) => {
    expect(isPrivateIp(ip)).toBe(true)
  })

  it.each(["8.8.8.8", "93.184.216.34", "172.32.0.1", "2606:4700::1111"])("treats %s as public", (ip) => {
    expect(isPrivateIp(ip)).toBe(false)
  })
})

describe("assertPublicUrl", () => {
  it.each([
    "http://127.0.0.1:5432",
    "http://localhost:3000/api/settings",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "file:///etc/passwd",
    "ftp://example.com/x",
    "http://user:pass@93.184.216.34/",
    "not a url",
  ])("rejects %s", async (url) => {
    await expect(assertPublicUrl(url)).rejects.toBeInstanceOf(UnsafeUrlError)
  })

  it("accepts a public IP literal", async () => {
    await expect(assertPublicUrl("https://93.184.216.34/jobs")).resolves.toBeInstanceOf(URL)
  })

  it("can be disabled with ALLOW_PRIVATE_URLS", async () => {
    process.env.ALLOW_PRIVATE_URLS = "true"
    await expect(assertPublicUrl("http://127.0.0.1:3000")).resolves.toBeInstanceOf(URL)
  })
})

describe("behind a login", () => {
  const visit = (path: string) => proxy(new NextRequest(`http://localhost:3000${path}`))

  it("lets a browser install the app, and nothing else", () => {
    process.env.APP_PASSWORD = crypto.randomUUID()
    for (const file of manifest().icons!) expect(visit(file.src).status).toBe(200)
    expect(visit("/manifest.webmanifest").status).toBe(200)
    expect(visit("/sw.js").status).toBe(200)
    expect(visit("/jobs").status).toBe(307)
    expect(visit("/api/jobs").status).toBe(401)
  })

  it.each([["https", true], ["http", false]])("over %s the session cookie is secure: %s", async (proto, secure) => {
    process.env.APP_PASSWORD = crypto.randomUUID()
    const res = await login(new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST", headers: { "x-forwarded-proto": proto }, body: JSON.stringify({ password: process.env.APP_PASSWORD }),
    }))
    expect(res.cookies.get("jf_session")?.secure ?? false).toBe(secure)
  })
})

describe("auth", () => {
  it("accepts everything when no password is configured", () => {
    delete process.env.APP_PASSWORD
    expect(isValidSessionToken(undefined)).toBe(true)
  })

  it("validates the session token derived from APP_PASSWORD", () => {
    const fixture = crypto.randomUUID()
    const otherFixture = crypto.randomUUID()
    process.env.APP_PASSWORD = fixture
    expect(isValidSessionToken(sessionTokenFor(fixture))).toBe(true)
    expect(isValidSessionToken(sessionTokenFor(otherFixture))).toBe(false)
    expect(isValidSessionToken(undefined)).toBe(false)
    expect(isCorrectPassword(fixture)).toBe(true)
    expect(isCorrectPassword(otherFixture)).toBe(false)
    expect(isCorrectPassword(123)).toBe(false)
  })

  it("invalidates sessions when the password changes", () => {
    const originalFixture = crypto.randomUUID()
    process.env.APP_PASSWORD = originalFixture
    const token = sessionTokenFor(originalFixture)
    process.env.APP_PASSWORD = crypto.randomUUID()
    expect(isValidSessionToken(token)).toBe(false)
  })
})

describe("secrets", () => {
  it("passes values through unchanged without SECRETS_KEY", () => {
    delete process.env.SECRETS_KEY
    expect(encryptSecret("ghp_abc")).toBe("ghp_abc")
    expect(decryptSecret("ghp_abc")).toBe("ghp_abc")
  })

  it("round-trips with SECRETS_KEY and never stores the plain value", () => {
    process.env.SECRETS_KEY = "a-long-random-key"
    const stored = encryptSecret("ghp_abc")
    expect(isEncrypted(stored)).toBe(true)
    expect(stored).not.toContain("ghp_abc")
    expect(decryptSecret(stored)).toBe("ghp_abc")
    expect(encryptSecret(stored)).toBe(stored) // no double encryption
  })

  it("returns null when the key is missing or wrong", () => {
    process.env.SECRETS_KEY = "key-one"
    const stored = encryptSecret("value")
    process.env.SECRETS_KEY = "key-two"
    expect(decryptSecret(stored)).toBeNull()
    delete process.env.SECRETS_KEY
    expect(decryptSecret(stored)).toBeNull()
  })
})

describe("pdf storage", () => {
  it.each(["../../.env", "/api/pdfs/../../.env", "/api/pdfs/evil.sh", "/api/pdfs/a b.pdf", "", null])(
    "never resolves a crafted path (%s)",
    (p) => {
      expect(resolvePdfFile(p)).toBeNull()
    }
  )

  it("builds a header-safe Content-Disposition", () => {
    const header = contentDisposition("attachment", 'CV – "Senior" Ingegnere.pdf')
    expect(header).toMatch(/^[\x20-\x7E]+$/)
    expect(header).toContain(`filename*=UTF-8''CV%20%E2%80%93%20%22Senior%22%20Ingegnere.pdf`)
  })
})
