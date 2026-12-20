import axios, { type AxiosRequestConfig, type AxiosResponse } from "axios"
import { lookup } from "dns/promises"
import { isIP } from "net"

// Guards every server-side fetch of a user-supplied URL (job pages, career
// pages, job sources) against SSRF: without this, "fetch this URL" could be
// pointed at http://db:5432, http://ollama:11434, http://localhost:3000/api/…,
// a cloud metadata endpoint (169.254.169.254) or anything else on your
// network, from inside the server.
//
// Set ALLOW_PRIVATE_URLS=true to disable the check (e.g. if you genuinely
// want to scrape a careers page hosted on your own LAN).

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "UnsafeUrlError"
  }
}

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + parseInt(part, 10), 0) >>> 0
}

function inV4Range(ip: string, cidr: string): boolean {
  const [base, bits] = cidr.split("/")
  const mask = bits === "0" ? 0 : (~0 << (32 - parseInt(bits, 10))) >>> 0
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask)
}

const PRIVATE_V4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "224.0.0.0/4",
  "240.0.0.0/4",
]

export function isPrivateIp(ip: string): boolean {
  const version = isIP(ip)
  if (version === 4) return PRIVATE_V4.some((cidr) => inV4Range(ip, cidr))
  if (version === 6) {
    const lower = ip.toLowerCase()
    if (lower === "::" || lower === "::1") return true
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    if (mapped) return isPrivateIp(mapped[1])
    return (
      lower.startsWith("fc") ||
      lower.startsWith("fd") || // unique local
      lower.startsWith("fe8") ||
      lower.startsWith("fe9") ||
      lower.startsWith("fea") ||
      lower.startsWith("feb") || // link-local
      lower.startsWith("ff") // multicast
    )
  }
  return true
}

function privateUrlsAllowed(): boolean {
  return process.env.ALLOW_PRIVATE_URLS === "true"
}

// Throws UnsafeUrlError unless the URL is http(s) and every address its
// hostname resolves to is public.
export async function assertPublicUrl(rawUrl: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new UnsafeUrlError("That doesn't look like a valid URL")
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError("Only http:// and https:// URLs are supported")
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError("URLs with embedded credentials are not supported")
  }
  if (privateUrlsAllowed()) return url

  const hostname = url.hostname.replace(/^\[|\]$/g, "")
  const addresses = isIP(hostname)
    ? [hostname]
    : (await lookup(hostname, { all: true }).catch(() => [])).map((a) => a.address)
  if (addresses.length === 0) {
    throw new UnsafeUrlError(`Could not resolve host "${hostname}"`)
  }
  if (addresses.some(isPrivateIp)) {
    throw new UnsafeUrlError(
      `Refusing to fetch "${hostname}": it points to a private/internal network address. Set ALLOW_PRIVATE_URLS=true if this is intentional.`
    )
  }
  return url
}

const MAX_REDIRECTS = 5

// axios GET that validates the initial URL and every redirect hop (a public
// page could otherwise 302 to an internal address). Also caps the response
// size so a huge download can't exhaust memory.
export async function safeGet<T = string>(rawUrl: string, config: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
  let current = rawUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(current)
    const response = await axios.get<T>(current, {
      timeout: 15000,
      maxContentLength: 10 * 1024 * 1024,
      ...config,
      maxRedirects: 0,
      validateStatus: (status) => (status >= 300 && status < 400) || (config.validateStatus ? config.validateStatus(status) : status >= 200 && status < 300),
    })
    if (response.status >= 300 && response.status < 400 && response.headers.location) {
      current = new URL(response.headers.location, current).toString()
      continue
    }
    return response
  }
  throw new Error(`Too many redirects while fetching ${rawUrl}`)
}
