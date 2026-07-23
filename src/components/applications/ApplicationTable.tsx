"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowUpDown,
  ExternalLink,
  MoreHorizontal,
  FileText,
  Trash2,
  Eye,
} from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { StatusBadge } from "./StatusBadge"
import { cn, formatDateShort, getScoreColor } from "@/lib/utils"
import type { Application, Job, JobAnalysis, CvVersion, CoverLetterVersion } from "@prisma/client"

type ApplicationWithRelations = Application & {
  job: Job & { analysis?: JobAnalysis | null }
  cvVersion?: CvVersion | null
  coverLetterVersion?: CoverLetterVersion | null
}

interface ApplicationTableProps {
  applications: ApplicationWithRelations[]
  onStatusChange?: (id: string, status: string) => void
  onDelete?: (id: string) => void
}

type SortKey = "title" | "company" | "status" | "score" | "date"

export function ApplicationTable({ applications, onStatusChange, onDelete }: ApplicationTableProps) {
  const router = useRouter()
  const [sortKey, setSortKey] = useState<SortKey>("date")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(key)
      setSortDir("desc")
    }
  }

  const sorted = [...applications].sort((a, b) => {
    let cmp = 0
    switch (sortKey) {
      case "title":
        cmp = a.job.title.localeCompare(b.job.title)
        break
      case "company":
        cmp = a.job.company.localeCompare(b.job.company)
        break
      case "status":
        cmp = a.status.localeCompare(b.status)
        break
      case "score":
        cmp = (a.job.analysis?.matchScore ?? 0) - (b.job.analysis?.matchScore ?? 0)
        break
      case "date":
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        break
    }
    return sortDir === "asc" ? cmp : -cmp
  })

  function SortHeader({ field, children }: { field: SortKey; children: React.ReactNode }) {
    return (
      <TableHead>
        <button
          type="button"
          onClick={() => toggleSort(field)}
          className="flex items-center gap-1 hover:text-foreground"
        >
          {children}
          <ArrowUpDown className="size-3" />
        </button>
      </TableHead>
    )
  }

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <SortHeader field="title">Job Title</SortHeader>
            <SortHeader field="company">Company</SortHeader>
            <SortHeader field="status">Status</SortHeader>
            <SortHeader field="score">Score</SortHeader>
            <SortHeader field="date">Applied</SortHeader>
            <TableHead>CV/CL</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.length === 0 ? (
            <TableRow>
              <TableCell className="h-24 text-center text-muted-foreground" colSpan={7}>
                No applications found.
              </TableCell>
            </TableRow>
          ) : (
            sorted.map((app) => {
              const score = app.job.analysis?.matchScore
              return (
                <TableRow
                  key={app.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/applications/${app.id}`)}
                >
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">{app.job.title}</span>
                      {app.job.sourceUrl && (
                        <a
                          href={app.job.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ExternalLink className="size-3" />
                          Source
                        </a>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>{app.job.company}</TableCell>
                  <TableCell>
                    <StatusBadge status={app.status} />
                  </TableCell>
                  <TableCell>
                    {score != null ? (
                      <span className={cn("font-medium", getScoreColor(score))}>
                        {Math.round(score)}%
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {app.appliedDate ? formatDateShort(app.appliedDate) : "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {app.cvVersion && (
                        <Badge variant="secondary" className="text-xs">CV</Badge>
                      )}
                      {app.coverLetterVersion && (
                        <Badge variant="secondary" className="text-xs">CL</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button variant="ghost" size="icon-sm" />}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MoreHorizontal className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => router.push(`/applications/${app.id}`)}>
                          <Eye className="size-4" />
                          View Details
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => router.push(`/jobs/${app.jobId}`)}>
                          <ExternalLink className="size-4" />
                          View Job
                        </DropdownMenuItem>
                        {app.cvVersion?.pdfPath && (
                          <DropdownMenuItem>
                            <FileText className="size-4" />
                            Download CV
                          </DropdownMenuItem>
                        )}
                        {app.coverLetterVersion?.pdfPath && (
                          <DropdownMenuItem>
                            <FileText className="size-4" />
                            Download CL
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => onDelete?.(app.id)}
                        >
                          <Trash2 className="size-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}
