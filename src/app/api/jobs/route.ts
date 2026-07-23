import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const where: any = {}

    const company = searchParams.get("company")
    if (company) {
      where.company = { contains: company, mode: "insensitive" }
    }

    const source = searchParams.get("source")
    if (source) {
      where.source = source
    }

    const remote = searchParams.get("remote")
    if (remote !== null) {
      where.remote = remote === "true"
    }

    const jobType = searchParams.get("jobType")
    if (jobType) {
      where.jobType = jobType
    }

    const search = searchParams.get("search")
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { company: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ]
    }

    const jobs = await db.job.findMany({
      where,
      include: { analysis: true },
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json(jobs)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch jobs" }, { status: 400 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    if (!body.title || !body.company) {
      return NextResponse.json({ error: "Title and company are required" }, { status: 400 })
    }

    const data = {
      title: body.title,
      company: body.company,
      location: body.location,
      description: body.description || "",
      requirements: body.requirements || [],
      responsibilities: body.responsibilities || [],
      salaryMin: body.salaryMin,
      salaryMax: body.salaryMax,
      currency: body.currency,
      jobType: body.jobType,
      seniorityLevel: body.seniorityLevel,
      remote: body.remote,
      source: body.source || "manual",
      sourceUrl: body.url || body.sourceUrl,
      postedDate: body.postedDate ? new Date(body.postedDate) : null,
    }

    const job = body.externalId
      ? await db.job.upsert({
          where: { externalId: body.externalId },
          create: { ...data, externalId: body.externalId },
          update: data,
        })
      : await db.job.create({ data })

    return NextResponse.json(job)
  } catch (error) {
    return NextResponse.json({ error: "Failed to create job" }, { status: 400 })
  }
}
