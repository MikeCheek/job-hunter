import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

interface ComparisonResult {
  jobs: Array<{
    id: string
    title: string
    company: string
    location: string | null
    salaryMin: number | null
    salaryMax: number | null
    jobType: string | null
    remote: boolean | null
    matchScore: number | null
    skillMatch: string[]
    skillGap: string[]
    recommendation: string | null
  }>
  comparison: {
    salaryComparison: { job1: string; job2: string; winner: "job1" | "job2" | "tie" }
    matchComparison: { job1: number; job2: number; winner: "job1" | "job2" | "tie" }
    skillsComparison: { job1Unique: string[]; job2Unique: string[]; common: string[] }
    locationComparison: { job1: string; job2: string }
    prosCons: {
      job1: { pros: string[]; cons: string[] }
      job2: { pros: string[]; cons: string[] }
    }
    summary: string
  }
}

function formatSalary(min: number | null, max: number | null): string {
  if (!min && !max) return "Not specified"
  const fmt = (n: number) => `$${(n / 1000).toFixed(0)}k`
  if (min && max) return `${fmt(min)} - ${fmt(max)}`
  if (min) return `From ${fmt(min)}`
  return `Up to ${fmt(max!)}`
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { jobIds } = body

    if (!jobIds || !Array.isArray(jobIds) || jobIds.length !== 2) {
      return NextResponse.json(
        { error: "Exactly 2 job IDs are required" },
        { status: 400 }
      )
    }

    const [job1, job2] = await Promise.all(
      jobIds.map((id: string) =>
        db.job.findUnique({
          where: { id },
          include: { analysis: true },
        })
      )
    )

    if (!job1 || !job2) {
      return NextResponse.json(
        { error: "One or both jobs not found" },
        { status: 404 }
      )
    }

    const profile = await db.profile.findFirst({
      include: { skills: true },
    })

    const profileSkills = profile?.skills.map((s) => s.name.toLowerCase()) || []

    const job1Skills = job1.analysis?.skillMatch || []
    const job2Skills = job2.analysis?.skillMatch || []
    const job1Gaps = job1.analysis?.skillGap || []
    const job2Gaps = job2.analysis?.skillGap || []

    const job1Set = new Set(job1Skills.map((s) => s.toLowerCase()))
    const job2Set = new Set(job2Skills.map((s) => s.toLowerCase()))
    const common = job1Skills.filter((s) => job2Set.has(s.toLowerCase()))
    const job1Unique = job1Skills.filter((s) => !job2Set.has(s.toLowerCase()))
    const job2Unique = job2Skills.filter((s) => !job1Set.has(s.toLowerCase()))

    const salary1Max = job1.salaryMax || job1.salaryMin || 0
    const salary2Max = job2.salaryMax || job2.salaryMin || 0
    let salaryWinner: "job1" | "job2" | "tie" = "tie"
    if (salary1Max > salary2Max) salaryWinner = "job1"
    else if (salary2Max > salary1Max) salaryWinner = "job2"

    const score1 = job1.analysis?.matchScore ?? 0
    const score2 = job2.analysis?.matchScore ?? 0
    let matchWinner: "job1" | "job2" | "tie" = "tie"
    if (score1 > score2) matchWinner = "job1"
    else if (score2 > score1) matchWinner = "job2"

    function buildProsCons(
      job: NonNullable<typeof job1>,
      skills: string[],
      gaps: string[],
      otherJob: NonNullable<typeof job2>,
      otherSkills: string[]
    ) {
      const pros: string[] = []
      const cons: string[] = []

      if (job.remote) pros.push("Remote work available")
      else if (otherJob.remote) cons.push("No remote work option")

      const sMin = job.salaryMin
      const sMax = job.salaryMax
      if (sMin || sMax) {
        const avg = ((sMin || 0) + (sMax || sMin || 0)) / 2
        const otherAvg = ((otherJob.salaryMin || 0) + (otherJob.salaryMax || otherJob.salaryMin || 0)) / 2
        if (avg > otherAvg) pros.push("Higher salary range")
        else if (avg < otherAvg) cons.push("Lower salary range")
      } else {
        cons.push("Salary not specified")
      }

      const matchPct = job.analysis?.matchScore ?? 0
      if (matchPct >= 80) pros.push("Excellent skill match")
      else if (matchPct >= 60) pros.push("Good skill match")
      else if (matchPct >= 40) pros.push("Moderate skill match")
      else cons.push("Low skill match")

      if (gaps.length === 0) pros.push("No skill gaps identified")
      else if (gaps.length <= 2) pros.push("Few skill gaps")
      else cons.push(`${gaps.length} skill gaps to address`)

      if (job.jobType) {
        if (job.jobType.toLowerCase().includes("full")) pros.push("Full-time position")
        else if (job.jobType.toLowerCase().includes("contract")) cons.push("Contract position (less stability)")
      }

      if (job.location) pros.push(`Located in ${job.location}`)
      else if (!job.remote) cons.push("Location not specified")

      if (job.analysis?.recommendation) {
        const rec = job.analysis.recommendation.toLowerCase()
        if (rec.includes("strong") || rec.includes("good") || rec.includes("recommend")) {
          pros.push("Positive recommendation")
        }
      }

      return { pros, cons }
    }

    const job1ProsCons = buildProsCons(job1, job1Skills, job1Gaps, job2, job2Skills)
    const job2ProsCons = buildProsCons(job2, job2Skills, job2Gaps, job1, job1Skills)

    const parts: string[] = []
    if (salaryWinner === "tie") {
      parts.push("Both jobs offer similar salary ranges")
    } else {
      const winnerJob = salaryWinner === "job1" ? job1 : job2
      parts.push(`${winnerJob.company} offers a higher salary`)
    }

    if (matchWinner === "tie") {
      parts.push("both match your skills equally")
    } else {
      const winnerJob = matchWinner === "job1" ? job1 : job2
      parts.push(`while ${winnerJob.company} is a better match for your skill set`)
    }

    if (job1.remote && !job2.remote) {
      parts.push(`${job1.company} offers remote work while ${job2.company} does not`)
    } else if (!job1.remote && job2.remote) {
      parts.push(`${job2.company} offers remote work while ${job1.company} does not`)
    }

    const overallWinner = score1 > score2 ? job1 : score2 > score1 ? job2 : null
    if (overallWinner) {
      parts.push(`Overall, ${overallWinner.company} appears to be the stronger option`)
    } else {
      parts.push("Overall, both positions are equally competitive")
    }

    const summary = parts.join(". ") + "."

    const result: ComparisonResult = {
      jobs: [
        {
          id: job1.id,
          title: job1.title,
          company: job1.company,
          location: job1.location,
          salaryMin: job1.salaryMin,
          salaryMax: job1.salaryMax,
          jobType: job1.jobType,
          remote: job1.remote,
          matchScore: job1.analysis?.matchScore ?? null,
          skillMatch: job1Skills,
          skillGap: job1Gaps,
          recommendation: job1.analysis?.recommendation ?? null,
        },
        {
          id: job2.id,
          title: job2.title,
          company: job2.company,
          location: job2.location,
          salaryMin: job2.salaryMin,
          salaryMax: job2.salaryMax,
          jobType: job2.jobType,
          remote: job2.remote,
          matchScore: job2.analysis?.matchScore ?? null,
          skillMatch: job2Skills,
          skillGap: job2Gaps,
          recommendation: job2.analysis?.recommendation ?? null,
        },
      ],
      comparison: {
        salaryComparison: {
          job1: formatSalary(job1.salaryMin, job1.salaryMax),
          job2: formatSalary(job2.salaryMin, job2.salaryMax),
          winner: salaryWinner,
        },
        matchComparison: {
          job1: score1,
          job2: score2,
          winner: matchWinner,
        },
        skillsComparison: {
          job1Unique,
          job2Unique,
          common,
        },
        locationComparison: {
          job1: job1.location || "Not specified",
          job2: job2.location || "Not specified",
        },
        prosCons: {
          job1: job1ProsCons,
          job2: job2ProsCons,
        },
        summary,
      },
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error("Compare error:", error)
    return NextResponse.json(
      { error: "Failed to compare jobs" },
      { status: 500 }
    )
  }
}
