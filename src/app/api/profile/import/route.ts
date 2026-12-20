import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { AiService } from "@/lib/ai"
import { extractedProfileSchema, type ExtractedProfile } from "@/lib/ai/schemas/extracted-profile"
import { buildProfileExtractionPrompt } from "@/lib/ai/prompts/profile-extraction"
import { extractJsonFromAiResponse } from "@/lib/ai/json-extraction"
import { verifyImportedProfile } from "@/lib/services/verify-import"
import axios from "axios"
import path from "path"
import os from "os"
import { existsSync } from "fs"

// Tesseract.js only OCRs raster images — it has no PDF parser of its own.
// So a PDF (especially a scanned/image-based one, which is exactly the
// case this fallback exists for) has to be rendered to page images first.
const MAX_OCR_PAGES = 10

async function renderPdfPagesToPngs(buffer: Buffer): Promise<Buffer[]> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs")
  const { createCanvas } = await import("@napi-rs/canvas")

  // pdfjs-dist normally auto-locates its worker script relative to its own
  // module URL, but that resolution fails in this bundled/standalone
  // runtime ("Setting up fake worker failed: Cannot find module ...").
  // Pointing it at the real file directly sidesteps that guesswork.
  pdfjsLib.GlobalWorkerOptions.workerSrc = path.join(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  )

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    standardFontDataUrl: path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/"),
    cMapUrl: path.join(process.cwd(), "node_modules/pdfjs-dist/cmaps/"),
    cMapPacked: true,
    disableFontFace: true,
    useSystemFonts: false,
  })

  const doc = await loadingTask.promise
  const pageCount = Math.min(doc.numPages, MAX_OCR_PAGES)
  const pngBuffers: Buffer[] = []

  try {
    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await doc.getPage(pageNum)
      // Scale up from the PDF's native ~72dpi coordinate space for
      // meaningfully higher-resolution (and more OCR-accurate) output.
      const viewport = page.getViewport({ scale: 2.0 })

      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
      const ctx = canvas.getContext("2d")

      await page.render({
        canvas: canvas as unknown as HTMLCanvasElement,
        canvasContext: ctx as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise

      pngBuffers.push(canvas.toBuffer("image/png"))
      page.cleanup()
    }
  } finally {
    await doc.cleanup()
    await loadingTask.destroy()
  }

  return pngBuffers
}

async function ocrPdf(buffer: Buffer): Promise<string> {
  const pageImages = await renderPdfPagesToPngs(buffer)
  if (pageImages.length === 0) {
    return ""
  }

  const Tesseract = await import("tesseract.js")
  // cachePath: the language data is cached in the temp dir rather than the
  // app's working directory, which isn't writable for the non-root container user.
  // langPath: the English model ships with the app (@tesseract.js-data/eng)
  // instead of being downloaded from a CDN on first use, so CV import works
  // offline. Falls back to the CDN if the package is missing.
  const localLangPath = path.join(process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int")
  const worker = await Tesseract.createWorker("eng", undefined, {
    cachePath: os.tmpdir(),
    ...(existsSync(localLangPath) && { langPath: localLangPath }),
  })
  try {
    const pageTexts: string[] = []
    for (const pageImage of pageImages) {
      const { data } = await worker.recognize(pageImage)
      pageTexts.push(data.text || "")
    }
    return pageTexts.join("\n\n")
  } finally {
    await worker.terminate()
  }
}

async function detectBestOllamaModel(baseUrl: string): Promise<string> {
  try {
    const res = await axios.get(`${baseUrl}/api/tags`, { timeout: 5000 })
    const models: Array<{ name: string; details?: { parameter_size?: string } }> = res.data?.models || []
    if (models.length === 0) return "llama3.1"

    const preferred = ["gemma4:latest", "qwen2.5-coder:7b", "neural-chat:latest", "phi3:latest"]
    for (const p of preferred) {
      if (models.some((m) => m.name === p)) return p
    }
    return models[0].name
  } catch {
    return "llama3.1"
  }
}

function normalizeExtracted(data: ExtractedProfile): ExtractedProfile {
  const skillCategories = ["Languages", "Frameworks", "Tools", "Soft Skills", "Domain Knowledge", "Other"]

  const skills = data.skills.map((s) => ({
    ...s,
    name: s.name.trim(),
    category: skillCategories.includes(s.category || "") ? s.category : "Other",
    proficiency: s.proficiency && s.proficiency >= 1 && s.proficiency <= 5 ? Math.round(s.proficiency) : null,
  }))

  const seen = new Set<string>()
  const uniqueSkills = skills.filter((s) => {
    const key = s.name.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  const experiences = data.experiences.map((e) => ({
    ...e,
    company: e.company.trim(),
    position: e.position.trim(),
    achievements: e.achievements.map((a) => {
      let text = a.trim()
      if (text && !/^[A-Z]/.test(text)) {
        text = text.charAt(0).toUpperCase() + text.slice(1)
      }
      return text
    }).filter(Boolean),
  }))

  const education = data.education.map((e) => ({
    ...e,
    institution: e.institution.trim(),
    degree: e.degree.trim(),
  }))

  const projects = data.projects.map((p) => ({
    ...p,
    name: p.name.trim(),
    technologies: p.technologies.map((t) => t.trim()).filter(Boolean),
  }))

  const certifications = data.certifications.map((c) => ({
    ...c,
    name: c.name.trim(),
  }))

  return {
    ...data,
    firstName: normalizeName(data.firstName),
    lastName: normalizeName(data.lastName),
    email: data.email.trim().toLowerCase(),
    phone: data.phone.trim(),
    location: data.location.trim(),
    summary: data.summary.trim(),
    linkedinUrl: normalizeUrl(data.linkedinUrl, "linkedin.com/in/"),
    githubUrl: normalizeUrl(data.githubUrl, "github.com/"),
    portfolioUrl: normalizeUrl(data.portfolioUrl),
    skills: uniqueSkills,
    experiences,
    education,
    projects,
    certifications,
  }
}

// CVs often write the name in capitals.
function normalizeName(name: string): string {
  const trimmed = name.trim()
  return trimmed.length > 3 && trimmed === trimmed.toUpperCase()
    ? trimmed.toLowerCase().replace(/(?<=^|[\s'’-])\p{L}/gu, (letter) => letter.toUpperCase())
    : trimmed
}

// A CV may give only the username of a known site.
function normalizeUrl(value: string, site?: string): string {
  const url = value.trim()
  if (!url) return ""
  if (site && /^@?[\w-]+$/.test(url)) return `https://${site}${url.replace("@", "")}`
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get("file") as File | null

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 })
    }

    const parts = file.name.split(".")
    const ext = (parts[parts.length - 1] || "").toLowerCase()
    const isTex = ext === "tex" || ext === "latex"
    const isPdf = ext === "pdf" || file.type === "application/pdf"

    if (!isTex && !isPdf) {
      return NextResponse.json(
        { error: "Invalid file type. Upload a PDF or LaTeX (.tex) file." },
        { status: 400 }
      )
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File too large. Max 10MB." }, { status: 400 })
    }

    let cvText = ""

    if (isPdf) {
      const arrayBuffer = await file.arrayBuffer()
      const pdfBuffer = Buffer.from(arrayBuffer)

      try {
        const { PDFParse } = await import("pdf-parse")
        const parser = new PDFParse({ data: new Uint8Array(pdfBuffer) })
        try {
          const result = await parser.getText()
          cvText = result?.text || ""
        } finally {
          await parser.destroy()
        }
      } catch {
        // pdf-parse failed, will fall through to OCR
      }

      if (!cvText || cvText.trim().length < 30) {
        console.log("PDF text extraction insufficient, falling back to OCR...")
        try {
          cvText = await ocrPdf(pdfBuffer)
        } catch (ocrError) {
          console.error("OCR failed:", ocrError instanceof Error ? ocrError.message : ocrError)
          return NextResponse.json(
            { error: "Could not extract text from PDF via text extraction or OCR. The file may be corrupted or empty." },
            { status: 400 }
          )
        }
      }

      if (!cvText || cvText.trim().length < 30) {
        return NextResponse.json(
          { error: "Could not extract any meaningful text from the PDF. Please ensure the file is not empty or purely image-based without text." },
          { status: 400 }
        )
      }
    } else {
      cvText = await file.text()

      if (!cvText || cvText.trim().length < 20) {
        return NextResponse.json(
          { error: "LaTeX file appears to be empty or too short." },
          { status: 400 }
        )
      }
    }

    const settings = await db.userSettings.findFirst()
    const provider = settings?.defaultAiProvider ?? "openrouter"
    // Only auto-pick an installed Ollama model when none is configured at
    // all — an explicitly chosen model (in Settings or OLLAMA_MODEL) is
    // always respected.
    let ollamaModel = settings?.ollamaModel || process.env.OLLAMA_MODEL || null
    if (provider === "ollama" && !ollamaModel) {
      ollamaModel = await detectBestOllamaModel(
        settings?.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || "http://localhost:11434"
      )
    }

    const aiService = new AiService({
      defaultAiProvider: provider,
      openrouterModel: settings?.openrouterModel ?? null,
      ollamaBaseUrl: settings?.ollamaBaseUrl ?? null,
      ollamaModel,
      localAiBaseUrl: settings?.localAiBaseUrl ?? null,
      localAiModel: settings?.localAiModel ?? null,
      temperature: settings?.temperature ?? 0.7,
    })

    const prompt = buildProfileExtractionPrompt(cvText)
    const response = await aiService.generateRaw(
      prompt,
      "You copy data from CVs into JSON without changing or adding anything. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning.",
      undefined,
      16384
    )

    const jsonStr = extractJsonFromAiResponse(response)

    const raw = JSON.parse(jsonStr)
    const extracted = extractedProfileSchema.parse(raw)
    const { profile, removed } = verifyImportedProfile(normalizeExtracted(extracted), cvText)
    if (removed.length > 0) console.log(`[cv-import] Left out ${removed.length} item(s) not found in the CV`)

    return NextResponse.json({ ...profile, removed })
  } catch (error) {
    console.error("CV import error:", error)
    return NextResponse.json(
      { error: `Failed to parse CV: ${error instanceof Error ? error.message : "Unknown error"}` },
      { status: 400 }
    )
  }
}
