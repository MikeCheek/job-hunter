"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ExternalLink,
  RefreshCw,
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { STATUS_OPTIONS } from "./ApplicationCard"
import { StatusBadge } from "./StatusBadge"
import { cn, formatDateShort, getScoreColor } from "@/lib/utils"
import type { Application, Job, JobAnalysis, CvVersion, CoverLetterVersion } from "@prisma/client"

type ApplicationWithRelations = Application & {
  job: Job & { analysis?: JobAnalysis | null }
  cvVersion?: CvVersion | null
  coverLetterVersion?: CoverLetterVersion | null
}

export type ApplicationSortKey = "title" | "company" | "status" | "score" | "date"
export type ApplicationSort = { key: ApplicationSortKey; direction: "asc" | "desc" }

interface ApplicationTableProps {
  sort: ApplicationSort
  onSort: (key: ApplicationSortKey) => void
  applications: ApplicationWithRelations[]
  onStatusChange?: (id: string, status: string) => void
  onDelete?: (id: string) => void
}

export function ApplicationTable({ applications, sort, onSort, onStatusChange, onDelete }: ApplicationTableProps) {
  const router = useRouter()

  // A plain render helper, not a component: defining a component inside
  // render gives it a new identity every render (remount on each update).
  function sortHeader(field: ApplicationSortKey, children: React.ReactNode) {
    const active = sort.key === field
    const direction = sort.direction === "asc" ? "ascending" : "descending"
    const SortIcon = active ? (sort.direction === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown

    return (
      <TableHead aria-sort={active ? direction : undefined}>
        <button
          type="button"
          onClick={() => onSort(field)}
          className="flex items-center gap-1 hover:text-foreground"
        >
          {children}
          <SortIcon className="size-3" />
        </button>
      </TableHead>
    )
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            {sortHeader("title", "Job Title")}
            {sortHeader("company", "Company")}
            {sortHeader("status", "Status")}
            {sortHeader("score", "Score")}
            {sortHeader("date", "Applied")}
            <TableHead>CV/CL</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {applications.length === 0 ? (
            <TableRow>
              <TableCell className="h-24 text-center text-muted-foreground" colSpan={7}>
                No applications found.
              </TableCell>
            </TableRow>
          ) : (
            applications.map((app) => {
              const score = app.job.analysis?.matchScore
              return (
                <TableRow
                  key={app.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/applications/${app.id}`)}
                >
                  <TableCell>
                    <div className="flex flex-col">
                      <Link href={`/applications/${app.id}`} prefetch={false} onClick={(event) => event.stopPropagation()} className="max-w-64 whitespace-normal wrap-break-word font-medium hover:underline">{app.job.title}</Link>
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
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button variant="ghost" size="icon-sm" aria-label="Application actions" />}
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
                        {onStatusChange && (
                          <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                              <RefreshCw className="size-4" />
                              Change status
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent>
                              {STATUS_OPTIONS.map((status) => (
                                <DropdownMenuItem
                                  key={status}
                                  disabled={status === app.status}
                                  onClick={() => onStatusChange(app.id, status)}
                                >
                                  {status.replace(/_/g, " ")}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuSubContent>
                          </DropdownMenuSub>
                        )}
                        {app.cvVersion?.pdfPath && (
                          <DropdownMenuItem onClick={() => window.open(`/api/cv/${app.cvVersion!.id}/download`, "_blank")}>
                            <FileText className="size-4" />
                            Download CV
                          </DropdownMenuItem>
                        )}
                        {app.coverLetterVersion?.pdfPath && (
                          <DropdownMenuItem
                            onClick={() => window.open(`/api/cover-letter/${app.coverLetterVersion!.id}/download`, "_blank")}
                          >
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
