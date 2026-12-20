// The "Save to JobFinder" button: a bookmark that opens /save with a copy of
// the page it's pressed on. The copy travels after the "#", which browsers
// don't send to any server, so it works on sites that block requests to other
// addresses, and through the login page.

export interface SavePayload {
  url: string
  pageTitle: string
  html: string
  selection: string
  key: string
}

// Browsers accept addresses of about 2 million characters (Chrome, Edge) or 1
// million (Firefox); a page that is longer is sent as plain text.
const MAX_LENGTH = 900_000

// Runs on somebody else's page, so it can't use anything from outside itself.
function collect(app: string, key: string, limit: number) {
  const copy = document.documentElement.cloneNode(true) as HTMLElement
  copy
    .querySelectorAll('script:not([type="application/ld+json"]),style,link,meta,svg,img,picture,video,audio,canvas,iframe,noscript,template,input,textarea,select')
    .forEach((el) => el.remove())
  copy.querySelectorAll("*").forEach((el) => {
    Array.from(el.attributes).forEach((attribute) => {
      if (!/^(class|id|type|data-testid)$/.test(attribute.name)) el.removeAttribute(attribute.name)
    })
  })
  const pack = (html: string) =>
    encodeURIComponent(
      JSON.stringify({ url: location.href, pageTitle: document.title, html, selection: String(getSelection() || ""), key })
    )
  let data = pack(copy.outerHTML.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " "))
  if (data.length > limit) {
    const text = document.body.innerText.slice(0, 60_000).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    // What the site tells search engines about the ad is short, and complete.
    const described = Array.from(copy.querySelectorAll("script"), (el) => el.outerHTML).join("")
    data = pack(`<body>${described.length < limit / 6 ? described : ""}${text.replace(/\n/g, "<br>")}</body>`)
  }
  const address = `${app}/save#${data}`
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- runs on another site
  if (!window.open(address)) location.assign(address)
}

export function saveButtonCode(app: string, key: string): string {
  return `javascript:${encodeURIComponent(`(${collect.toString()})(${JSON.stringify(app)},${JSON.stringify(key)},${MAX_LENGTH})`)}`
}

export function readPayload(hash: string): SavePayload | null {
  if (hash.length < 2) return null
  try {
    const data = JSON.parse(decodeURIComponent(hash.slice(1)))
    return typeof data?.url === "string" && typeof data?.html === "string" ? data : null
  } catch {
    return null
  }
}
