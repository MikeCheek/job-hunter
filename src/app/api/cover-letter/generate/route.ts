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
    const builtInTemplates = templateService.getDefaultCoverLetterTemplates()
    const builtIn = builtInTemplates.find((t) => t.id === templateId)

    let clTemplate = await db.coverLetterTemplate.findUnique({ where: { id: templateId } })

    if (!clTemplate && builtIn) {
      clTemplate = await db.coverLetterTemplate.create({
        data: {
          name: builtIn.name,
          description: builtIn.description,
          latexCode: builtIn.latexCode,
          style: builtIn.style,
          isDefault: true,
          profileId: profile.id,
        },
      })
    }

    if (!clTemplate) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 })
    }

    const aiAdapter = createAiAdapter(settings)

    const builder = new CvBuilder()
    let latex: string
    let pdf: Buffer

    try {
      const result = await builder.buildCoverLetter(job, profile, templateId, aiAdapter, settings?.coverLetterRules)
      latex = result.latex
      pdf = result.pdf
    } catch (buildError) {
      if (builtIn) {
        console.warn("AI-based cover letter generation failed, using non-AI fallback content:", buildError)
        const fallbackContent = builder.buildFallbackCoverContent(profile, job)
        latex = builder.replacePlaceholders(builtIn.latexCode, fallbackContent)
        const compiler = new LatexCompiler()
        try {
          pdf = await compiler.compile(latex)
        } catch (compileError) {
          const message = compileError instanceof Error ? compileError.message : "Unknown compile error"
          console.error("Cover letter LaTeX compilation failed:", compileError)
          return NextResponse.json(
            { error: `Failed to compile cover letter: ${message}`, latex },
            { status: 500 }
          )
        }
      } else {
        throw buildError
      }
    }

    const pdfFileName = `cover-letter-${Date.now()}.pdf`
    const pdfPath = `/api/pdfs/${pdfFileName}`

    const pdfDir = join(process.cwd(), "public", "pdfs")
    await mkdir(pdfDir, { recursive: true })
    await writeFile(join(pdfDir, pdfFileName), pdf)

    const clVersion = await db.coverLetterVersion.create({
      data: {
        name: `${job.title} - ${job.company}`,
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        templateId: clTemplate.id,
        latexCode: latex,
        pdfPath,
      },
    })

    return NextResponse.json({
      coverLetterVersionId: clVersion.id,
      latex: clVersion.latexCode,
      pdfUrl: clVersion.pdfPath,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate cover letter"
    console.error("Cover letter generation failed:", error)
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
