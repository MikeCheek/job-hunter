"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Download, ExternalLink, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ListPagination, ListPageSize, useListPagination } from "@/components/shared/ListPagination"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "@/lib/toast"
import {
  AVAILABILITY_LABELS, DEFAULT_FINDING_FILTERS, REMOTE_LABELS, SCORE_EVIDENCE_LABELS,
  TEXT_EVIDENCE_LABELS, UNKNOWN_COUNTRY, filterFindings, findingFilterParams,
} from "@/lib/research-findings"
import type { SearchFinding, SearchResults } from "@/lib/services/search-results"

// Dates arrive as text.
type Finding = Omit<SearchFinding, "postedDate" | "lastSeenAt" | "lastCheckedAt"> & { postedDate: string | null; lastSeenAt: string | null; lastCheckedAt: string | null }
type Results = Omit<SearchResults, "jobs" | "createdAt"> & { createdAt: string; jobs: Finding[] }

const SOURCES: Record<string, string> = { linkedin: "LinkedIn", adzuna: "Adzuna", indeed: "Indeed", custom: "My Job Sources", manual: "Added by you" }
const NOT_STATED = <span className="text-muted-foreground">Not stated</span>
const day = (date: string | null) =>
  date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null

export default function SearchResultsPage() {
  const id = useParams().id as string
  const [results, setResults] = useState<Results | null>(null)
  const [missing, setMissing] = useState(false)
  const [filters, setFilters] = useState(DEFAULT_FINDING_FILTERS)
  const [checking, setChecking] = useState<string | null>(null)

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
    for (const job of results?.jobs ?? []) {
      for (const country of job.countries.length ? job.countries : [UNKNOWN_COUNTRY]) {
        counts.set(country, (counts.get(country) ?? 0) + 1)
      }
    }
    return [...counts].sort((a, b) => b[1] - a[1])
  }, [results])

  const shown = useMemo(() => filterFindings(results?.jobs ?? [], filters), [results, filters])
  const findings = useListPagination(shown, JSON.stringify([id, filters]))
  const coverage = useListPagination(results?.coverage ?? [], id)

  async function checkListing(job: Finding) {
    setChecking(job.id)
    try {
      const res = await fetch(`/api/jobs/${job.id}/enrich?verify=1`, { method: "POST" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Could not check the listing.")
      await load()
      if (data.checked) toast.success("Listing checked")
      else toast.info(data.problem || "The source did not return a readable ad.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not check the listing.")
    } finally {
      setChecking(null)
    }
  }

  if (missing) return <p className="p-8 text-muted-foreground">This search no longer exists.</p>
  if (!results) return <Loader2 className="m-8 size-5 animate-spin text-muted-foreground" />

  const csvPath = `/api/research-tasks/${id}/results`
  const filteredCsv = findingFilterParams(filters)
  filteredCsv.set("format", "csv")
  filteredCsv.set("scope", "filtered")

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/searches" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
            <ArrowLeft className="size-3.5" /> All searches
          </Link>
          <h1 className="wrap-break-word text-3xl font-semibold tracking-tight">{results.keywords.join(", ")}</h1>
          <p className="text-sm text-muted-foreground">{`${results.locations.join("; ") || "Anywhere"} · ${day(results.createdAt)}`}</p>
        </div>
        {results.jobs.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {shown.length > 0 && (
              <Button variant="outline" render={<a href={`${csvPath}?${filteredCsv}`} download />} nativeButton={false}>
                <Download /> Export filtered CSV
              </Button>
            )}
            <Button variant="ghost" render={<a href={`${csvPath}?format=csv`} download />} nativeButton={false}>
              Export all results
            </Button>
          </div>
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
          <h2 id="search-findings" tabIndex={-1} className="scroll-mt-20 text-base font-semibold">{`${shown.length} job${shown.length === 1 ? "" : "s"}`}</h2>
          {shown.length > 10 && <ListPageSize {...findings} />}
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
            <FindingSelect label="Country" value={filters.country} onChange={(country) => setFilters({ ...filters, country })}>
              <option value="">All countries</option>
              {countries.map(([name, count]) => (
                <option key={name} value={name}>{`${name === UNKNOWN_COUNTRY ? "Country not stated" : name} (${count})`}</option>
              ))}
            </FindingSelect>
            <FindingSelect label="Text read" value={filters.text} onChange={(text) => setFilters({ ...filters, text })}>
              <option value="">Any text</option>
              {Object.entries(TEXT_EVIDENCE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </FindingSelect>
            <FindingSelect label="Availability" value={filters.availability} onChange={(availability) => setFilters({ ...filters, availability })}>
              <option value="">Any status</option>
              {Object.entries(AVAILABILITY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </FindingSelect>
            <FindingSelect label="Remote" value={filters.remote} onChange={(remote) => setFilters({ ...filters, remote })}>
              <option value="">Any arrangement</option>
              <option value="any">Remote mentioned</option>
              {Object.entries(REMOTE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </FindingSelect>
            <FindingSelect label="Posted within" value={filters.days} onChange={(days) => setFilters({ ...filters, days })}>
              <option value="">Any age</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </FindingSelect>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" className="size-4 accent-primary" checked={filters.includeOther}
                onChange={(event) => setFilters({ ...filters, includeOther: event.target.checked })} />
              Include closed and off-topic jobs
            </label>
            {results.jobs.some((job) => job.outsideTargetCountries) && (
              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" className="size-4 accent-primary" checked={filters.onlyTargetCountries}
                  onChange={(event) => setFilters({ ...filters, onlyTargetCountries: event.target.checked })} />
                Hide listings outside target countries
              </label>
            )}
            {findingFilterParams(filters).size > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setFilters(DEFAULT_FINDING_FILTERS)}>Clear filters</Button>
            )}
          </div>
          {shown.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">{results.status === "running" ? "Nothing yet." : "No jobs to show."}</p>
          ) : (
            <>
              <ul className="divide-y md:hidden">
                {findings.entries.map((job) => (
                  <FindingItem key={job.id} job={job} checking={checking} onCheck={checkListing} />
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
                      <TableHead>Dates</TableHead>
                      <TableHead>Ad</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {findings.entries.map((job) => (
                      <FindingRow key={job.id} job={job} checking={checking} onCheck={checkListing} />
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ListPagination label="Search results pagination" headingId="search-findings" {...findings} />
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

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="search-coverage" tabIndex={-1} className="scroll-mt-20 text-base font-semibold">What was searched</h2>
          <div className="flex flex-wrap items-center gap-2">
            {results.coverage.length > 10 && <ListPageSize {...coverage} />}
            <Button variant="ghost" size="sm" render={<a href={`${csvPath}?format=coverage`} download />} nativeButton={false}>
              <Download /> Export coverage CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {results.coverage.length === 0 ? (
            <p className="text-sm text-muted-foreground">Coverage has not been recorded for this search.</p>
          ) : <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Place</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {coverage.entries.map((entry) => (
                <TableRow key={`${entry.place}|${entry.source}`}>
                  <TableCell>{entry.place}</TableCell>
                  <TableCell>{SOURCES[entry.source] ?? entry.source.replace(/^custom:/, "")}</TableCell>
                  <TableCell className="whitespace-normal">
                    {entry.status === "ok" && `${entry.found} found`}
                  {entry.note && <p className="text-xs text-muted-foreground">{entry.note}</p>}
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
          </Table>}
          <ListPagination label="Search coverage pagination" headingId="search-coverage" {...coverage} />
        </CardContent>
      </Card>
    </div>
  )
}

function FindingSelect({ label, value, onChange, children }: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-10 min-w-0 rounded-lg border border-input bg-background px-2">
        {children}
      </select>
    </label>
  )
}

interface FindingProps {
  job: Finding
  checking: string | null
  onCheck: (job: Finding) => void
}

function Match({ job }: { job: Finding }) {
  return (
    <div className="space-y-0.5">
      <div className="font-semibold tabular-nums">{job.score === null ? "No score" : `${job.score}%`}</div>
      {job.scoreEvidence && <div className="text-xs text-muted-foreground">{SCORE_EVIDENCE_LABELS[job.scoreEvidence]}</div>}
    </div>
  )
}

function FindingTitle({ job }: { job: Finding }) {
  return (
    <div className="min-w-0 space-y-1">
      <Link href={`/jobs/${job.id}`} prefetch={false} className="wrap-break-word font-semibold hover:underline">{job.title}</Link>
      <p className="wrap-break-word text-sm text-muted-foreground">{job.company ?? "Hiring company not stated"}</p>
      <div className="flex flex-wrap gap-1">
        {!job.matchesKeywords && <Badge variant="outline">No match in available text</Badge>}
        {job.jobType && <Badge variant="secondary">{job.jobType}</Badge>}
      </div>
      <div className="space-y-0.5 wrap-break-word text-xs text-muted-foreground">
        {job.titleMatches.length > 0 && <p>Title: {job.titleMatches.join(", ")}</p>}
        {job.textMatches.length > 0 && <p>{job.text === "beginning" ? "Snippet" : "Ad"}: {job.textMatches.join(", ")}</p>}
        {job.combinedMatches.length > 0 && <p>Title and text: {job.combinedMatches.join(", ")}</p>}
      </div>
      {(job.alternateListings.length > 0 || job.possibleReposts.length > 0) && (
        <details className="text-xs text-muted-foreground">
          <summary className="w-fit rounded py-1 text-primary focus-visible:outline-2 focus-visible:outline-ring">Related listings</summary>
          <ul className="space-y-1 py-1">
            {job.alternateListings.map((entry) => (
              <li key={entry.id}><Link href={`/jobs/${entry.id}`} prefetch={false} className="hover:underline">Same URL / {entry.sourceName}</Link></li>
            ))}
            {job.possibleReposts.map((id, index) => (
              <li key={id}><Link href={`/jobs/${id}`} prefetch={false} className="hover:underline">Possible repost {index + 1}</Link></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function Place({ job }: { job: Finding }) {
  const countries = job.countries.filter((country) => !job.location?.toLowerCase().includes(country.toLowerCase()))
  return (
    <div className="space-y-1 wrap-break-word">
      <div>{job.location || countries.join(", ") || "Location not stated"}</div>
      {job.location && countries.length > 0 && <div className="text-xs text-muted-foreground">{countries.join(", ")}</div>}
      {job.outsideTargetCountries && <Badge variant="outline">Outside target countries</Badge>}
      {job.countryEvidence === "stored" && <div className="text-xs text-muted-foreground">Country from saved search data</div>}
      {job.remoteEvidence !== "unknown" && <div className="text-xs text-muted-foreground">{REMOTE_LABELS[job.remoteEvidence]}</div>}
    </div>
  )
}

function Pay({ job }: { job: Finding }) {
  if (job.salaryNeedsReview) return <span className="text-amber-400">Salary needs verification</span>
  return job.salary ?? NOT_STATED
}

function FindingDates({ job }: { job: Finding }) {
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <div>{job.postedDate ? `Posted ${day(job.postedDate)}` : "Posted date not stated"}</div>
      {job.lastSeenAt && <div>Last seen {day(job.lastSeenAt)}</div>}
    </div>
  )
}

function Listing({ job, checking, onCheck }: FindingProps) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Badge variant={job.closed ? "destructive" : job.availability === "open" ? "secondary" : "outline"}>
        {AVAILABILITY_LABELS[job.availability]}
      </Badge>
      {job.lastCheckedAt && <div className="text-xs text-muted-foreground">Checked {day(job.lastCheckedAt)}</div>}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {job.url ? (
          <a href={job.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 wrap-break-word text-primary hover:underline">
            {job.sourceName} <ExternalLink className="size-3 shrink-0" />
          </a>
        ) : job.sourceName}
        <span>{TEXT_EVIDENCE_LABELS[job.text]}</span>
      </div>
      {job.url && (
        <Button size="sm" variant="outline" className="max-w-full" disabled={checking !== null} onClick={() => onCheck(job)}>
          {checking === job.id ? "Checking..." : "Check listing"}
        </Button>
      )}
    </div>
  )
}

function FindingItem(props: FindingProps) {
  const { job } = props
  return (
    <li className="space-y-2 py-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <FindingTitle job={job} />
        <div className="w-24 shrink-0 text-right"><Match job={job} /></div>
      </div>
      <Place job={job} />
      <div><Pay job={job} /></div>
      <FindingDates job={job} />
      <Listing {...props} />
    </li>
  )
}

function FindingRow(props: FindingProps) {
  const { job } = props
  return (
    <TableRow>
      <TableCell className="max-w-28 align-top whitespace-normal"><Match job={job} /></TableCell>
      <TableCell className="max-w-80 align-top whitespace-normal"><FindingTitle job={job} /></TableCell>
      <TableCell className="max-w-48 align-top whitespace-normal"><Place job={job} /></TableCell>
      <TableCell className="max-w-36 align-top whitespace-normal"><Pay job={job} /></TableCell>
      <TableCell className="align-top whitespace-normal"><FindingDates job={job} /></TableCell>
      <TableCell className="max-w-44 align-top whitespace-normal"><Listing {...props} /></TableCell>
    </TableRow>
  )
}
