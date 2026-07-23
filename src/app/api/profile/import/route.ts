import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { AiService } from "@/lib/ai"
import { extractedProfileSchema, type ExtractedProfile } from "@/lib/ai/schemas/extracted-profile"
import { buildProfileExtractionPrompt } from "@/lib/ai/prompts/profile-extraction"
import axios from "axios"
import path from "path"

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
  const worker = await Tesseract.createWorker("eng")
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
    proficiency: s.proficiency && s.proficiency >= 1 && s.proficiency <= 5 ? s.proficiency : 3,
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
    firstName: data.firstName.trim(),
    lastName: data.lastName.trim(),
    email: data.email.trim().toLowerCase(),
    phone: data.phone.trim(),
    location: data.location.trim(),
    summary: data.summary.trim(),
    linkedinUrl: normalizeUrl(data.linkedinUrl),
    githubUrl: normalizeUrl(data.githubUrl),
    portfolioUrl: normalizeUrl(data.portfolioUrl),
    skills: uniqueSkills,
    experiences,
    education,
    projects,
    certifications,
  }
}

function normalizeUrl(url: string): string {
  if (!url) return ""
  url = url.trim()
  if (url && !url.startsWith("http")) {
    url = "https://" + url
  }
  return url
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
        const pdfParse = await import("pdf-parse")
        const PDFParser = (pdfParse as any).PDFParse || (pdfParse as any).default
        const parser = new PDFParser(new Uint8Array(pdfBuffer))
        await parser.load()
        const result = await parser.getText()
        cvText = result?.text || ""
        parser.destroy()
      } catch {
        // pdf-parse failed, will fall through to OCR
      }

      if (!cvText || cvText.trim().length < 30) {
        console.log("PDF text extraction insufficient, falling back to OCR...")
        try {
          cvText = await ocrPdf(pdfBuffer)
        } catch (ocrError: any) {
          console.error("OCR failed:", ocrError.message)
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

    const profile = await db.profile.findFirst()
    const settings = profile
      ? await db.userSettings.findUnique({ where: { profileId: profile.id } })
      : null

    const provider = settings?.defaultAiProvider ?? "openrouter"
    const ollamaModel = settings?.ollamaModel || process.env.OLLAMA_MODEL || "llama3.1"
    const ollamaBaseUrl = settings?.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || "http://localhost:11434"
    const detectedModel =
      provider === "ollama"
        ? await detectBestOllamaModel(ollamaBaseUrl)
        : ollamaModel
    const useModel = ollamaModel === "llama3.1" && detectedModel !== "llama3.1" ? detectedModel : ollamaModel

    const aiService = new AiService({
      defaultAiProvider: provider,
      openrouterApiKey: settings?.openrouterApiKey ?? null,
      openrouterModel: settings?.openrouterModel ?? null,
      ollamaBaseUrl: settings?.ollamaBaseUrl ?? null,
      ollamaModel: useModel,
      temperature: settings?.temperature ?? 0.7,
    } as any)

    const prompt = buildProfileExtractionPrompt(cvText)
    const response = await (aiService as any).callProvider(
      prompt,
      "You are an expert CV parser and career advisor. Always respond with valid JSON only. Never add commentary.",
      0.2,
      16384
    )

    const jsonMatch = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
    const jsonStr = jsonMatch
      ? jsonMatch[1].trim()
      : response.match(/\{[\s\S]*\}/)?.[0] ?? response.trim()

    const raw = JSON.parse(jsonStr)
    const extracted = extractedProfileSchema.parse(raw)
    const normalized = normalizeExtracted(extracted)

    return NextResponse.json(normalized)
  } catch (error: any) {
    console.error("CV import error:", error)
    return NextResponse.json(
      { error: `Failed to parse CV: ${error.message || "Unknown error"}` },
      { status: 400 }
    )
  }
}
