import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

const DEFAULT_CV_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Include at most 3 of the most relevant projects",
  "Always include education and work experience sections",
  "Highlight experience and skills tailored to the specific position being applied for",
  "List skills most relevant to the position first, then other skills",
  "Include a brief mention of soft skills and personal interests",
]

const DEFAULT_COVER_LETTER_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Tailor the tone and content to the specific position and company",
  "Reference specific, genuine connections between the candidate's background and the role — avoid generic phrasing",
]

export async function GET() {
  try {
    const settings = await db.userSettings.findFirst()

    if (!settings) {
      const profile = await db.profile.findFirst()
      if (!profile) {
        return NextResponse.json({
          defaultAiProvider: "openrouter",
          openrouterApiKey: "",
          openrouterModel: null,
          ollamaBaseUrl: null,
          ollamaModel: null,
          temperature: 0.7,
          defaultKeywords: [],
          defaultLocations: [],
          excludeKeywords: [],
          minMatchScore: 50,
          emailAlerts: false,
          alertFrequency: "daily",
          githubToken: "",
          kaggleUsername: "",
          kaggleKey: "",
          cvRules: DEFAULT_CV_RULES,
          coverLetterRules: DEFAULT_COVER_LETTER_RULES,
        })
      }

      const settings_ = await db.userSettings.create({
        data: { profileId: profile.id },
      })

      return NextResponse.json(settings_)
    }

    return NextResponse.json(settings)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 400 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json()

    const existing = await db.userSettings.findFirst()

    if (!existing) {
      const profile = await db.profile.findFirst()
      if (!profile) {
        return NextResponse.json({ error: "Profile not found. Create a profile first." }, { status: 404 })
      }

      const settings = await db.userSettings.create({
        data: {
          profileId: profile.id,
          defaultAiProvider: body.defaultAiProvider || body.aiProvider,
          openrouterApiKey: body.openrouterApiKey,
          openrouterModel: body.openrouterModel,
          ollamaBaseUrl: body.ollamaBaseUrl,
          ollamaModel: body.ollamaModel,
          temperature: body.temperature,
          defaultKeywords: body.defaultKeywords,
          defaultLocations: body.defaultLocations,
          excludeKeywords: body.excludeKeywords,
          minMatchScore: body.minMatchScore,
          emailAlerts: body.emailAlerts,
          alertFrequency: body.alertFrequency,
          githubToken: body.githubToken,
          kaggleUsername: body.kaggleUsername,
          kaggleKey: body.kaggleKey,
          cvRules: body.cvRules,
          coverLetterRules: body.coverLetterRules,
        },
      })

      return NextResponse.json(settings)
    }

    const settings = await db.userSettings.update({
      where: { id: existing.id },
      data: {
        ...(body.defaultAiProvider !== undefined && { defaultAiProvider: body.defaultAiProvider }),
        ...(body.aiProvider !== undefined && { defaultAiProvider: body.aiProvider }),
        ...(body.openrouterApiKey !== undefined && { openrouterApiKey: body.openrouterApiKey }),
        ...(body.openrouterModel !== undefined && { openrouterModel: body.openrouterModel }),
        ...(body.ollamaBaseUrl !== undefined && { ollamaBaseUrl: body.ollamaBaseUrl }),
        ...(body.ollamaModel !== undefined && { ollamaModel: body.ollamaModel }),
        ...(body.temperature !== undefined && { temperature: body.temperature }),
        ...(body.defaultKeywords !== undefined && { defaultKeywords: body.defaultKeywords }),
        ...(body.defaultLocations !== undefined && { defaultLocations: body.defaultLocations }),
        ...(body.excludeKeywords !== undefined && { excludeKeywords: body.excludeKeywords }),
        ...(body.minMatchScore !== undefined && { minMatchScore: body.minMatchScore }),
        ...(body.emailAlerts !== undefined && { emailAlerts: body.emailAlerts }),
        ...(body.alertFrequency !== undefined && { alertFrequency: body.alertFrequency }),
        ...(body.githubToken !== undefined && { githubToken: body.githubToken }),
        ...(body.kaggleUsername !== undefined && { kaggleUsername: body.kaggleUsername }),
        ...(body.kaggleKey !== undefined && { kaggleKey: body.kaggleKey }),
        ...(body.cvRules !== undefined && { cvRules: body.cvRules }),
        ...(body.coverLetterRules !== undefined && { coverLetterRules: body.coverLetterRules }),
      },
    })

    return NextResponse.json(settings)
  } catch (error) {
    return NextResponse.json({ error: "Failed to update settings" }, { status: 400 })
  }
}
