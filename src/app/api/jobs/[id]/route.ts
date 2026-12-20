import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { normalizeCurrency, normalizePeriod } from "@/lib/salary"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const job = await db.job.findUnique({
      where: { id },
      include: { analysis: true, applications: true },
    })

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    return NextResponse.json(job)
  } catch {
    return NextResponse.json({ error: "Failed to fetch job" }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const existing = await db.job.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    const job = await db.job.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.company !== undefined && { company: body.company }),
        ...(body.location !== undefined && { location: body.location }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.requirements !== undefined && { requirements: body.requirements }),
        ...(body.responsibilities !== undefined && { responsibilities: body.responsibilities }),
        ...(body.salaryMin !== undefined && { salaryMin: body.salaryMin }),
        ...(body.salaryMax !== undefined && { salaryMax: body.salaryMax }),
        ...(body.currency !== undefined && { currency: normalizeCurrency(body.currency) }),
        ...(body.salaryPeriod !== undefined && { salaryPeriod: normalizePeriod(body.salaryPeriod) }),
        ...(body.jobType !== undefined && { jobType: body.jobType }),
        ...(body.remote !== undefined && { remote: body.remote }),
        ...(body.starred !== undefined && { starred: body.starred }),
        ...(body.hidden !== undefined && { hidden: body.hidden }),
        ...(body.source !== undefined && { source: body.source }),
        ...(body.url !== undefined && { sourceUrl: body.url }),
        ...(body.sourceUrl !== undefined && { sourceUrl: body.sourceUrl }),
        ...(body.postedDate !== undefined && {
          postedDate: body.postedDate ? new Date(body.postedDate) : null,
        }),
      },
      include: { analysis: true },
    })

    return NextResponse.json(job)
  } catch {
    return NextResponse.json({ error: "Failed to update job" }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const existing = await db.job.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    await db.job.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete job" }, { status: 500 })
  }
}
