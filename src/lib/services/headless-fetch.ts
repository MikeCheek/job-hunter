import { isIP } from "net"
import { assertPublicUrl, isPrivateIp } from "@/lib/net/safe-fetch"

// Last-resort fallback for pages that need real JavaScript execution to
// show their content (a React/Vue SPA career page with no server-rendered
// listings, for instance) — everything else in this feature (known ATS
// platform APIs, plain fetch, header variation) is much cheaper and
// covers the common cases, so this only gets reached when those have
// already failed.
//
// Requires Chromium to be available in the environment (installed via
// apt-get in the Dockerfile's runner stage, with PUPPETEER_EXECUTABLE_PATH
// pointing at it) — this is NOT verified to work end-to-end in every
// environment, since it depends on the container actually having
// Chromium's system dependencies satisfied. Degrades gracefully (returns
// null, logs why) rather than throwing, if launching the browser fails
// for any reason — so a misconfigured or missing Chromium never breaks
// the rest of the job-source feature, it just means this last-resort tier
// isn't available.
// Synchronous best-effort check for sub-requests made by the rendered page
// (redirects, XHR, iframes): blocks private IP literals, localhost and
// single-label hostnames like "db" / "ollama" (Docker service names).
function isObviouslyInternalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase()
  if (isIP(host)) return isPrivateIp(host)
  return host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || !host.includes(".")
}

export async function fetchRenderedHtml(url: string): Promise<string | null> {
  try {
    await assertPublicUrl(url)
  } catch (err) {
    console.warn(`[headless-fetch] Refusing to render ${url}:`, err instanceof Error ? err.message : err)
    return null
  }

  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH
  if (!executablePath) {
    console.warn(
      "[headless-fetch] PUPPETEER_EXECUTABLE_PATH is not set — skipping headless rendering fallback. See Dockerfile for how this should be configured."
    )
    return null
  }

  let puppeteer: typeof import("puppeteer-core")
  try {
    puppeteer = await import("puppeteer-core")
  } catch (err) {
    console.warn("[headless-fetch] puppeteer-core is not installed — skipping headless rendering fallback:", err instanceof Error ? err.message : err)
    return null
  }

  let browser
  try {
    browser = await puppeteer.launch({
      executablePath,
      headless: true,
      // Standard flags for running Chromium inside a Docker container —
      // the sandbox specifically needs disabling since most containers
      // run as root or lack the kernel features it depends on.
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    })

    const page = await browser.newPage()
    if (process.env.ALLOW_PRIVATE_URLS !== "true") {
      await page.setRequestInterception(true)
      page.on("request", (request) => {
        let blocked = false
        try {
          const { protocol, hostname } = new URL(request.url())
          blocked = (protocol === "http:" || protocol === "https:") ? isObviouslyInternalHost(hostname) : !["data:", "blob:", "about:"].includes(protocol)
        } catch {
          blocked = true
        }
        if (blocked) request.abort().catch(() => {})
        else request.continue().catch(() => {})
      })
    }
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    )
    await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 })
    const html = await page.content()
    return html
  } catch (err) {
    console.warn(`[headless-fetch] Failed to render ${url}:`, err instanceof Error ? err.message : err)
    return null
  } finally {
    if (browser) {
      await browser.close().catch(() => {})
    }
  }
}
