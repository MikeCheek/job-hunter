import { createServer, type Server } from "http"

// Stand-ins for what the app talks to, so the tests need no AI model, no keys
// and no job site.

function listen(server: Server, port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, () => resolve(server))
  })
}

const analysis = {
  matchScore: 73, skillMatch: ["Python"], skillGap: [], experienceMatch: true, educationMatch: true,
  summary: "A good match.", recommendation: "Good Fit", suggestedCvFocus: [], salaryEstimate: "",
}
const extraction = {
  title: "Python Developer", company: "Rossi", location: "Milano",
  description: "TRANSLATED: we are looking for a Python developer for our payments team in Milan.",
  requirements: ["Python"], responsibilities: [], salaryMin: null, salaryMax: null, currency: "", salaryPeriod: "",
  jobType: "full-time", seniorityLevel: "", remote: false, originalLanguage: "Italian", originalDescription: "",
}

const TRANSLATION = "TRANSLATED: we are looking for a Python developer for our payments team in Milan. ".repeat(6)

// An OpenAI-compatible server that recognizes the app's questions.
export function startFakeAi(port: number) {
  const asked: string[] = []
  const answer = (prompt: string) => {
    const ids = [...prompt.matchAll(/\(jobId: "([^"]+)"\)/g)].map((m) => m[1])
    if (prompt.includes("Translate this job ad")) return TRANSLATION
    if (ids.length > 0) return { results: ids.map((jobId) => ({ jobId, ...analysis })) }
    if (prompt.includes("## Raw Page Text")) return { ...extraction, ...(prompt.includes("matchScore") && analysis) }
    return analysis
  }
  const text = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value))
  const server = createServer((req, res) => {
    let body = ""
    req.on("data", (chunk) => (body += chunk))
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json")
      if (req.url?.endsWith("/models")) return res.end(JSON.stringify({ data: [{ id: "fake", context_length: 32768 }] }))
      if (!req.url?.endsWith("/chat/completions")) {
        res.statusCode = 404
        return res.end("{}")
      }
      const prompt = JSON.parse(body).messages.map((m: { content: string }) => m.content).join("\n")
      asked.push(prompt)
      // The app asks for its answers as a stream.
      res.setHeader("Content-Type", "text/event-stream")
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text(answer(prompt)) } }] })}\n\n`)
      res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`)
      res.end("data: [DONE]\n\n")
    })
  })
  return listen(server, port).then((s) => ({ server: s, asked }))
}

export const ITALIAN_AD =
  "Cerchiamo uno sviluppatore Python per il nostro team dei pagamenti di Milano. " +
  "Lavorerai con i colleghi di prodotto su un sistema che gestisce milioni di transazioni al giorno. ".repeat(4) +
  "Offriamo una RAL di 40.000 € - 50.000 € all'anno."

// A job site as strict as the real ones: nothing may be loaded from or sent to
// another address, and windows it opens can't reach back to it.
export function startJobSite(port: number) {
  const ad = {
    "@context": "https://schema.org", "@type": "JobPosting", title: "Sviluppatore Python",
    description: `<p>${ITALIAN_AD}</p>`, hiringOrganization: { name: "Rossi" },
    jobLocation: { address: { addressLocality: "Milano", addressCountry: "IT" } },
  }
  const page = (body: string, title: string) =>
    `<!doctype html><html><head><title>${title}</title></head><body><nav>Home</nav>${body}<script>document.title</script></body></html>`
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8")
    res.setHeader("Content-Security-Policy", "default-src 'none'; form-action 'self'")
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin")
    if (req.url === "/ad") {
      return res.end(page(`<script type="application/ld+json">${JSON.stringify(ad)}</script><h1>Sviluppatore Python</h1><input value="private"><p>${ITALIAN_AD}</p>`, "Sviluppatore Python"))
    }
    if (req.url === "/long") {
      const filler = `<div class="row">${"Something else on this page. ".repeat(4)}</div>`.repeat(12_000)
      return res.end(page(`<script type="application/ld+json">${JSON.stringify({ ...ad, title: "Cuoco" })}</script><h1>Cuoco</h1>${filler}`, "Cuoco"))
    }
    if (req.url === "/plain") return res.end(page(`<p>${"An ad that names nobody, for a job with cakes. ".repeat(12)}</p>`, "Pastry chef"))
    res.statusCode = 404
    res.end(page("", "Not found"))
  })
  return listen(server, port)
}
