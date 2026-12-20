import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET() {
  try {
    const searches = await db.savedSearch.findMany({ orderBy: { createdAt: "desc" } })
    return NextResponse.json(searches)
  } catch {
    return NextResponse.json({ error: "Failed to fetch saved searches" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    if (!body.name || typeof body.name !== "string") {
      return NextResponse.json({ error: "Name is required" }, { status: 400 })
    }
    if (!body.keywords || !Array.isArray(body.keywords) || body.keywords.length === 0) {
      return NextResponse.json({ error: "At least one keyword is required" }, { status: 400 })
    }

    const saved = await db.savedSearch.create({
      data: {
        name: body.name,
        keywords: body.keywords,
        locations: body.locations || [],
        sources: body.sources || ["linkedin"],
        prompt: body.prompt || null,
        seniorityLevel: body.seniorityLevel || null,
        jobType: body.jobType || null,
        remote: typeof body.remote === "boolean" ? body.remote : null,
        autoFetchDetails: body.autoFetchDetails ?? true,
        autoAnalyze: body.autoAnalyze ?? true,
        thorough: body.thorough === true,
      },
    })

    return NextResponse.json(saved)
  } catch {
    return NextResponse.json({ error: "Failed to save search" }, { status: 500 })
  }
}
