"use client"

import { useState, useEffect } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import {
  GitCompareArrows,
  MapPin,
  Briefcase,
  DollarSign,
  Check,
  X,
  Loader2,
  Building2,
  Wifi,
  WifiOff,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MatchScoreDisplay } from "@/components/jobs/MatchScoreDisplay"
import { cn } from "@/lib/utils"
import type { Job, JobAnalysis } from "@prisma/client"

type JobWithAnalysis = Job & { analysis?: JobAnalysis | null }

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

function WinnerBadge({ winner }: { winner: "job1" | "job2" | "tie" }) {
  if (winner === "tie") {
    return (
      <Badge variant="secondary" className="text-xs">
        Tie
      </Badge>
    )
  }
  return (
    <Badge className="text-xs bg-green-100 text-green-800">
      {winner === "job1" ? "Job 1 wins" : "Job 2 wins"}
    </Badge>
  )
}

export function JobComparator() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [jobs, setJobs] = useState<JobWithAnalysis[]>([])
  const [selectedJob1, setSelectedJob1] = useState(searchParams.get("job1") || "")
  const [selectedJob2, setSelectedJob2] = useState(searchParams.get("job2") || "")
  const [result, setResult] = useState<ComparisonResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("/api/jobs")
      .then((res) => res.json())
      .then((data) => setJobs(data.jobs || data || []))
      .catch(() => {})
  }, [])

  async function handleCompare() {
    if (!selectedJob1 || !selectedJob2) {
      setError("Please select both jobs")
      return
    }
    if (selectedJob1 === selectedJob2) {
      setError("Please select two different jobs")
      return
    }

    setIsLoading(true)
    setError("")
    setResult(null)

    try {
      const res = await fetch("/api/jobs/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobIds: [selectedJob1, selectedJob2] }),
      })
      if (!res.ok) throw new Error("Failed to compare")
      const data = await res.json()
      setResult(data)

      router.push(`/jobs/compare?job1=${selectedJob1}&job2=${selectedJob2}`, { scroll: false })
    } catch {
      setError("Failed to compare jobs. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  function getJobLabel(id: string) {
    const job = jobs.find((j) => j.id === id)
    if (!job) return "Select a job"
    return `${job.title} @ ${job.company}`
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="text-sm font-medium mb-1.5 block">Job 1</label>
            <Select value={selectedJob1} onValueChange={(v) => setSelectedJob1(v ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select first job" />
              </SelectTrigger>
              <SelectContent>
                {jobs.map((job) => (
                  <SelectItem key={job.id} value={job.id}>
                    {job.title} @ {job.company}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <GitCompareArrows className="size-5 text-muted-foreground shrink-0 hidden sm:block mb-1" />

          <div className="flex-1">
            <label className="text-sm font-medium mb-1.5 block">Job 2</label>
            <Select value={selectedJob2} onValueChange={(v) => setSelectedJob2(v ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select second job" />
              </SelectTrigger>
              <SelectContent>
                {jobs.map((job) => (
                  <SelectItem key={job.id} value={job.id}>
                    {job.title} @ {job.company}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            onClick={handleCompare}
            disabled={isLoading || !selectedJob1 || !selectedJob2}
            className="shrink-0"
          >
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <GitCompareArrows className="size-4" />
            )}
            Compare
          </Button>
        </CardContent>
      </Card>

      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="py-3">
            <p className="text-sm text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      {result && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.jobs.map((job, idx) => (
              <Card key={job.id}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        Job {idx + 1}
                      </Badge>
                      <span>{job.title}</span>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Building2 className="size-4" />
                      <span>{job.company}</span>
                    </div>
                    {job.matchScore !== null && (
                      <MatchScoreDisplay score={job.matchScore} size="sm" />
                    )}
                  </div>

                  {job.location && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin className="size-4" />
                      <span>{job.location}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <DollarSign className="size-4" />
                    <span>
                      {job.salaryMin || job.salaryMax
                        ? `${job.salaryMin ? `$${(job.salaryMin / 1000).toFixed(0)}k` : "?"} - ${job.salaryMax ? `$${(job.salaryMax / 1000).toFixed(0)}k` : "?"}`
                        : "Not specified"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    {job.remote ? (
                      <Wifi className="size-4 text-green-600" />
                    ) : (
                      <WifiOff className="size-4" />
                    )}
                    <span>{job.remote ? "Remote available" : "On-site"}</span>
                  </div>

                  {job.jobType && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Briefcase className="size-4" />
                      <span>{job.jobType}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Salary Comparison</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div className="text-sm">
                  <span className="font-medium">{result.comparison.salaryComparison.job1}</span>
                </div>
                <WinnerBadge winner={result.comparison.salaryComparison.winner} />
                <div className="text-sm">
                  <span className="font-medium">{result.comparison.salaryComparison.job2}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Match Score Comparison</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <MatchScoreDisplay score={result.comparison.matchComparison.job1} size="md" />
                <WinnerBadge winner={result.comparison.matchComparison.winner} />
                <MatchScoreDisplay score={result.comparison.matchComparison.job2} size="md" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Skills Analysis</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {result.comparison.skillsComparison.common.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">Shared Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.comparison.skillsComparison.common.map((skill) => (
                      <Badge key={skill} className="bg-blue-100 text-blue-800 text-xs">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {result.comparison.skillsComparison.job1Unique.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">Job 1 Unique Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.comparison.skillsComparison.job1Unique.map((skill) => (
                      <Badge key={skill} className="bg-purple-100 text-purple-800 text-xs">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {result.comparison.skillsComparison.job2Unique.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">Job 2 Unique Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.comparison.skillsComparison.job2Unique.map((skill) => (
                      <Badge key={skill} className="bg-orange-100 text-orange-800 text-xs">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.jobs.map((job, idx) => {
              const key = idx === 0 ? "job1" : "job2"
              const prosCons = result.comparison.prosCons[key]
              return (
                <Card key={job.id}>
                  <CardHeader>
                    <CardTitle className="text-base">{job.title} @ {job.company}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div>
                      <p className="text-sm font-medium text-green-700 mb-2">Pros</p>
                      <ul className="space-y-1.5">
                        {prosCons.pros.map((pro, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm">
                            <Check className="size-4 text-green-600 mt-0.5 shrink-0" />
                            <span>{pro}</span>
                          </li>
                        ))}
                        {prosCons.pros.length === 0 && (
                          <li className="text-sm text-muted-foreground">No pros identified</li>
                        )}
                      </ul>
                    </div>

                    <Separator />

                    <div>
                      <p className="text-sm font-medium text-red-700 mb-2">Cons</p>
                      <ul className="space-y-1.5">
                        {prosCons.cons.map((con, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm">
                            <X className="size-4 text-red-600 mt-0.5 shrink-0" />
                            <span>{con}</span>
                          </li>
                        ))}
                        {prosCons.cons.length === 0 && (
                          <li className="text-sm text-muted-foreground">No cons identified</li>
                        )}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Summary & Recommendation</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed">{result.comparison.summary}</p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
