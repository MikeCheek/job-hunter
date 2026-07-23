import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { CvBuilder } from "@/lib/services/latex/builder"
import { TemplateService } from "@/lib/services/latex/templates"
import { LatexCompiler } from "@/lib/services/latex/compiler"
import { mkdir, writeFile } from "fs/promises"
import { join } from "path"

export async function POST(req: NextRequest) {
  try {
    const { jobId, templateId } = await req.json()

    if (!jobId || !templateId) {
      return NextResponse.json({ error: "jobId and templateId are required" }, { status: 400 })
    }

    const job = await db.job.findUnique({ where: { id: jobId } })
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    const profile = await db.profile.findFirst({
      include: {
        skills: true,
        experiences: true,
        projects: true,
        education: true,
        certifications: true,
        settings: true,
      },
    })
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const settings = profile.settings || (await db.userSettings.findFirst())

    const templateService = new TemplateService()
    const builtInTemplates = templateService.getDefaultCvTemplates()
    const builtIn = builtInTemplates.find((t) => t.id === templateId)

    let cvTemplate = await db.cvTemplate.findUnique({ where: { id: templateId } })

    if (!cvTemplate && builtIn) {
      cvTemplate = await db.cvTemplate.create({
        data: {
          name: builtIn.name,
          description: builtIn.description,
          latexCode: builtIn.latexCode,
          style: builtIn.style,
          maxPages: builtIn.maxPages,
          isDefault: true,
          profileId: profile.id,
        },
      })
    }

    if (!cvTemplate) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 })
    }

    const aiAdapter = createAiAdapter(settings)

    const builder = new CvBuilder()
    let latex: string
    let pdf: Buffer

    try {
      const result = await builder.buildCv(job, profile, templateId, aiAdapter, settings?.cvRules)
      latex = result.latex
      pdf = result.pdf
    } catch (buildError) {
      if (builtIn) {
        console.warn("AI-based CV generation failed, using non-AI fallback content:", buildError)
        const fallbackContent = builder.buildFallbackContent(profile)
        latex = builder.replacePlaceholders(builtIn.latexCode, fallbackContent)
        const compiler = new LatexCompiler()
        try {
          pdf = await compiler.compile(latex)
        } catch (compileError) {
          const message = compileError instanceof Error ? compileError.message : "Unknown compile error"
          console.error("CV LaTeX compilation failed:", compileError)
          return NextResponse.json(
            { error: `Failed to compile CV: ${message}`, latex },
            { status: 500 }
          )
        }
      } else {
        throw buildError
      }
    }

    const pdfFileName = `cv-${Date.now()}.pdf`
    const pdfPath = `/api/pdfs/${pdfFileName}`

    const pdfDir = join(process.cwd(), "public", "pdfs")
    await mkdir(pdfDir, { recursive: true })
    await writeFile(join(pdfDir, pdfFileName), pdf)

    const cvVersion = await db.cvVersion.create({
      data: {
        name: `${job.title} - ${job.company}`,
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        templateId: cvTemplate.id,
        latexCode: latex,
        pdfPath,
      },
    })

    return NextResponse.json({
      cvVersionId: cvVersion.id,
      latex: cvVersion.latexCode,
      pdfUrl: cvVersion.pdfPath,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate CV"
    console.error("CV generation failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

function createAiAdapter(settings: any) {
  return {
    generate: async (prompt: string): Promise<string> => {
      if (!settings) throw new Error("No AI settings configured")

      const providerName = settings.defaultAiProvider || settings.aiProvider || "openrouter"

      if (providerName === "ollama") {
        const { OllamaProvider } = await import("@/lib/ai/providers/ollama")
        const provider = new OllamaProvider(
          settings.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || undefined,
          settings.ollamaModel || process.env.OLLAMA_MODEL || undefined
        )
        return provider.generate(prompt, {
          temperature: settings.temperature ?? 0.7,
          maxTokens: 4096,
        })
      }

      // The API key is intentionally environment-only, not stored via
      // Settings — set OPENROUTER_API_KEY in your deployment environment.
      const apiKey = process.env.OPENROUTER_API_KEY
      if (!apiKey) {
        throw new Error(
          "OpenRouter is selected as your AI provider (in Settings), but OPENROUTER_API_KEY is not set in the environment."
        )
      }
      const { OpenRouterProvider } = await import("@/lib/ai/providers/openrouter")
      const provider = new OpenRouterProvider(
        apiKey,
        settings.openrouterModel || process.env.OPENROUTER_MODEL || undefined
      )
      return provider.generate(prompt, {
        temperature: settings.temperature ?? 0.7,
        maxTokens: 4096,
      })
    },
  }
}
