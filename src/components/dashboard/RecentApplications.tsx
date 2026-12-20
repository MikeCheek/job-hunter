"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { StatusBadge } from "@/components/applications/StatusBadge"
import { Button } from "@/components/ui/button"
import { formatDateShort } from "@/lib/utils"
import { sharedFetch } from "@/lib/shared-fetch"

interface RecentApplication {
  id: string
  status: string
  createdAt: string
  job: {
    id: string
    title: string
    company: string
  }
}

export function RecentApplications() {
  const [applications, setApplications] = useState<RecentApplication[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchRecent() {
      try {
        const res = await sharedFetch("/api/applications")
        if (!res.ok) throw new Error("Failed")
        const data: RecentApplication[] = await res.json()
        setApplications(
          data
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
            )
            .slice(0, 5)
        )
      } catch {
        // silently fail
      } finally {
        setLoading(false)
      }
    }
    fetchRecent()
  }, [])

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold tracking-tight">Recent applications</h2>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : applications.length === 0 ? (
          <div className="rounded-lg border border-dashed p-4">
            <p className="font-medium">No applications yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Open a job listing and create an application to start tracking it.</p>
            <Button className="mt-3" variant="outline" render={<Link href="/jobs" />} nativeButton={false}>
              Browse jobs <ArrowRight />
            </Button>
          </div>
        ) : (
          <div className="divide-y">
            {applications.map((app) => (
              <Link
                key={app.id}
                href={`/applications/${app.id}`}
                className="flex items-center justify-between gap-3 px-1 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <div className="min-w-0 flex-1">
                  <p className="wrap-break-word text-sm font-medium">
                    {app.job.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {app.job.company} · {formatDateShort(app.createdAt)}
                  </p>
                </div>
                <StatusBadge status={app.status} className="h-auto min-h-5 max-w-[45%] whitespace-normal text-right" />
              </Link>
            ))}
          </div>
        )}
        {!loading && applications.length > 0 && (
          <div className="mt-4">
            <Button variant="ghost" size="sm" render={<Link href="/applications" />} nativeButton={false}>
              View all <ArrowRight className="size-3.5" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
