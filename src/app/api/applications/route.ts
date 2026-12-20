import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Prisma, ApplicationStatus } from "@prisma/client"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const where: Prisma.ApplicationWhereInput = {}

    const status = searchParams.get("status")
    if (status) {
      where.status = status as ApplicationStatus
    }

    const search = searchParams.get("search")
    if (search) {
      where.OR = [
        { notes: { contains: search, mode: "insensitive" } },
        { job: { title: { contains: search, mode: "insensitive" } } },
        { job: { company: { contains: search, mode: "insensitive" } } },
      ]
    }

    const dateFrom = searchParams.get("dateFrom")
    const dateTo = searchParams.get("dateTo")
    if (dateFrom || dateTo) {
      where.createdAt = {
        ...(dateFrom && { gte: new Date(dateFrom) }),
        ...(dateTo && { lte: new Date(dateTo) }),
      }
    }

    const hasCv = searchParams.get("hasCv")
    if (hasCv === "true") {
      where.cvVersionId = { not: null }
    } else if (hasCv === "false") {
      where.cvVersionId = null
    }

    const hasCoverLetter = searchParams.get("hasCoverLetter")
    if (hasCoverLetter === "true") {
      where.coverLetterVersionId = { not: null }
    } else if (hasCoverLetter === "false") {
      where.coverLetterVersionId = null
    }

    const applications = await db.application.findMany({
      where,
      include: {
        job: {
          include: { analysis: true },
        },
        cvVersion: true,
        coverLetterVersion: true,
      },
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json(applications)
  } catch {
    return NextResponse.json({ error: "Failed to fetch applications" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    if (!body.jobId) {
      return NextResponse.json({ error: "Job ID is required" }, { status: 400 })
    }

    const job = await db.job.findUnique({ where: { id: body.jobId } })
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    // One application per job: a second one would split notes, documents
    // and pipeline progress across two records.
    const existing = await db.application.findFirst({ where: { jobId: body.jobId }, select: { id: true } })
    if (existing) {
      return NextResponse.json(
        { error: "You already have an application for this job", existingId: existing.id },
        { status: 409 }
      )
    }

    const application = await db.application.create({
      data: {
        jobId: body.jobId,
        status: body.status || "SAVED",
        notes: body.notes,
        cvVersionId: body.cvVersionId,
        coverLetterVersionId: body.coverLetterVersionId,
        appliedDate: body.appliedDate ? new Date(body.appliedDate) : null,
        followUpDate: body.followUpDate ? new Date(body.followUpDate) : null,
      },
      include: {
        job: true,
        cvVersion: true,
        coverLetterVersion: true,
      },
    })

    return NextResponse.json(application)
  } catch {
    return NextResponse.json({ error: "Failed to create application" }, { status: 500 })
  }
}
