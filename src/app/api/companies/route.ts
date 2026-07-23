import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const favourite = searchParams.get("favourite") === "true"
    const search = searchParams.get("search")

    const where: Record<string, unknown> = {}

    if (favourite) {
      where.isFavourite = true
    }

    if (search) {
      where.name = { contains: search, mode: "insensitive" }
    }

    const companies = await db.company.findMany({
      where,
      include: {
        _count: { select: { jobs: true } },
      },
      orderBy: [{ isFavourite: "desc" }, { name: "asc" }],
    })

    const companyIds = companies.map((c) => c.id)

    const newJobCounts = await db.companyJob.groupBy({
      by: ["companyId"],
      where: {
        companyId: { in: companyIds },
        isNew: true,
      },
      _count: true,
    })

    const newCountMap = new Map(
      newJobCounts.map((entry) => [entry.companyId, entry._count])
    )

    const result = companies.map((c) => ({
      ...c,
      jobCount: c._count.jobs,
      newJobsCount: newCountMap.get(c.id) ?? 0,
    }))

    return NextResponse.json(result)
  } catch (error) {
    console.error("[COMPANIES_GET]", error)
    return NextResponse.json(
      { error: "Failed to fetch companies" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { name, website, careerPageUrl, logoUrl, industry, location, size, description, notes, isFavourite } = body

    if (!name || typeof name !== "string") {
      return NextResponse.json({ error: "Name is required" }, { status: 400 })
    }

    const company = await db.company.create({
      data: {
        name,
        website: website || null,
        careerPageUrl: careerPageUrl || null,
        logoUrl: logoUrl || null,
        industry: industry || null,
        location: location || null,
        size: size || null,
        description: description || null,
        notes: notes || null,
        isFavourite: isFavourite ?? false,
      },
      include: { _count: { select: { jobs: true } } },
    })

    return NextResponse.json(company, { status: 201 })
  } catch (error) {
    console.error("[COMPANIES_POST]", error)
    return NextResponse.json(
      { error: "Failed to create company" },
      { status: 500 }
    )
  }
}
