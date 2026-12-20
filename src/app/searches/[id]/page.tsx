"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Download, ExternalLink, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { SearchFinding, SearchResults } from "@/lib/services/search-results"

// Dates arrive as text.
type Finding = Omit<SearchFinding, "postedDate" | "lastSeenAt"> & { postedDate: string | null; lastSeenAt: string | null }
type Results = Omit<SearchResults, "jobs" | "createdAt"> & { createdAt: string; jobs: Finding[] }

const SOURCES: Record<string, string> = { linkedin: "LinkedIn", adzuna: "Adzuna", indeed: "Indeed", custom: "My Job Sources", manual: "Added by you" }
const TEXT_READ = { full: "Read in full", beginning: "Only its beginning", none: "Not read" }
const NOT_STATED = <span className="text-muted-foreground">Not stated</span>
const day = (date: string | null) =>
  date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null

export default function SearchResultsPage() {
  const id = useParams().id as string
  const [results, setResults] = useState<Results | null>(null)
  const [missing, setMissing] = useState(false)
  const [country, setCountry] = useState("")
  const [showAll, setShowAll] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/research-tasks/${id}/results`)
      if (res.ok) setResults(await res.json())
      else if (res.status === 404) setMissing(true)
    } catch {
      // Tried again below while the search runs.
    }
  }, [id])

  const running = !missing && (results === null || results.status === "running")
  useEffect(() => {
    queueMicrotask(load)
    if (!running) return
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [load, running])

  const countries = useMemo(() => {
    const counts = new Map<string, number>()
    for (const job of results?.jobs ?? []) if (job.country) counts.set(job.country, (counts.get(job.country) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1])
  }, [results])

  if (missing) return <p className="p-8 text-muted-foreground">This search no longer exists.</p>
  if (!results) return <Loader2 className="m-8 size-5 animate-spin text-muted-foreground" />

  const inCountry = results.jobs.filter((job) => !country || job.country === country)
  const good = inCountry.filter((job) => job.matchesKeywords && !job.closed)
  const shown = showAll ? inCountry : good
  const left = inCountry.length - good.length

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/searches" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
            <ArrowLeft className="size-3.5" /> All searches
          </Link>
          <h1 className="text-xl font-semibold">{results.keywords.join(", ")}</h1>
          <p className="text-sm text-muted-foreground">{`${results.locations.join("; ") || "Anywhere"} · ${day(results.createdAt)}`}</p>
        </div>
        {results.jobs.length > 0 && (
          <Button variant="outline" render={<a href={`/api/research-tasks/${id}/results?format=csv`} download />} nativeButton={false}>
            <Download className="size-4" /> Spreadsheet (CSV)
          </Button>
        )}
      </div>

      {results.status === "running" && (
        <p role="status" className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
          <Loader2 className="size-4 animate-spin" />
          {`${results.stage ?? "Searching…"} You can leave this page: the search goes on.`}
        </p>
      )}
      {results.status !== "running" && results.error && (
        <p className="break-words rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">{results.error}</p>
      )}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{`${shown.length} job${shown.length === 1 ? "" : "s"}`}</CardTitle>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            {left > 0 && (
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
                {`Also show ${left} closed or off-topic`}
              </label>
            )}
            {countries.length > 1 && (
              <select
                aria-label="Country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="rounded-md border bg-background px-2 py-1"
              >
                <option value="">All countries</option>
                {countries.map(([name, count]) => (
                  <option key={name} value={name}>{`${name} (${count})`}</option>
                ))}
              </select>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Everything here is what the ad or the job board says, and “Not stated” means it doesn&apos;t say. Only the match
            score is the AI&apos;s opinion. Open the ad before you apply: it can change or close at any time.
          </p>
          {shown.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">{results.status === "running" ? "Nothing yet." : "No jobs to show."}</p>
          ) : (
            <>
            <ul className="divide-y md:hidden">
              {shown.map((job) => (
                <FindingItem key={job.id} job={job} />
              ))}
            </ul>
            <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Match</TableHead>
                  <TableHead>Job</TableHead>
                  <TableHead>Place</TableHead>
                  <TableHead>Salary</TableHead>
                  <TableHead>Posted</TableHead>
                  <TableHead>Ad</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((job) => (
                  <FindingRow key={job.id} job={job} />
                ))}
              </TableBody>
            </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>

      {results.indeedLinks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>The same search on Indeed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Indeed doesn&apos;t let apps search it. Open it here and add the jobs you like with the{" "}
              <Link href="/save" className="underline">Save button</Link>.
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {results.indeedLinks.map((link) => (
                <a
                  key={`${link.label}|${link.url}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline underline-offset-4"
                >
                  {link.label} <ExternalLink className="size-3" />
                </a>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {results.coverage.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>What was searched</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Place</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.coverage.map((entry) => (
                  <TableRow key={`${entry.place}|${entry.source}`}>
                    <TableCell>{entry.place}</TableCell>
                    <TableCell>{SOURCES[entry.source] ?? entry.source}</TableCell>
                    <TableCell className="whitespace-normal">
                      {entry.status === "ok" && `${entry.found} found`}
                      {entry.status === "not covered" && <span className="text-muted-foreground">Doesn&apos;t cover this country</span>}
                      {(entry.status === "failed" || entry.status === "skipped") && (
                        <span className="text-amber-600 dark:text-amber-500">
                          {`Not searched: ${entry.problem ?? "the source stopped answering"}`}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function FindingBadges({ job }: { job: Finding }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {job.closed && <Badge variant="destructive">Closed</Badge>}
      {!job.matchesKeywords && <Badge variant="outline">Doesn&apos;t mention your search</Badge>}
      {job.remote && <Badge variant="secondary">Remote</Badge>}
      {job.jobType && <Badge variant="secondary">{job.jobType}</Badge>}
    </div>
  )
}

function SourceLink({ job }: { job: Finding }) {
  const source = SOURCES[job.source] ?? job.source
  if (!job.url) return source
  return (
    <a href={job.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline pointer-coarse:min-h-9">
      {source} <ExternalLink className="size-3" />
    </a>
  )
}

// The same facts as a row of the table, for phones.
function FindingItem({ job }: { job: Finding }) {
  const place = [job.location, job.country && !job.location?.includes(job.country) ? job.country : null].filter(Boolean).join(", ")
  return (
    <li className="space-y-1 py-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <Link href={`/jobs/${job.id}`} className="min-w-0 break-words text-base font-medium">{job.title}</Link>
        <span className="shrink-0 font-medium">
          {job.score === null ? <span className="text-muted-foreground">No score</span> : `${job.score}%`}
        </span>
      </div>
      <div className="text-muted-foreground">{`${job.company} · ${place || "Place not stated"}`}</div>
      <div>{job.salary ?? <span className="text-muted-foreground">Salary not stated</span>}</div>
      <FindingBadges job={job} />
      <div className="flex flex-wrap items-center gap-x-3 text-muted-foreground">
        <SourceLink job={job} />
        <span>{TEXT_READ[job.text]}</span>
        <span>{job.postedDate ? `Posted ${day(job.postedDate)}` : "Date not stated"}</span>
      </div>
    </li>
  )
}

function FindingRow({ job }: { job: Finding }) {
  return (
    <TableRow>
      <TableCell className="font-medium">
        {job.score === null ? <span className="text-muted-foreground">No score</span> : `${job.score}%`}
      </TableCell>
      <TableCell className="max-w-80 whitespace-normal">
        <Link href={`/jobs/${job.id}`} className="font-medium hover:underline">{job.title}</Link>
        <div className="text-muted-foreground">{job.company}</div>
        <FindingBadges job={job} />
      </TableCell>
      <TableCell className="max-w-56 whitespace-normal">
        {job.location ?? NOT_STATED}
        {job.country && !job.location?.includes(job.country) && <div className="text-muted-foreground">{job.country}</div>}
      </TableCell>
      <TableCell className="whitespace-normal">{job.salary ?? NOT_STATED}</TableCell>
      <TableCell>{day(job.postedDate) ?? NOT_STATED}</TableCell>
      <TableCell>
        <SourceLink job={job} />
        <div className="text-xs text-muted-foreground">{TEXT_READ[job.text]}</div>
      </TableCell>
    </TableRow>
  )
}
