"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getStatusColor, formatDateShort } from "@/lib/utils"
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
        <CardTitle>Recent Applications</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : applications.length === 0 ? (
          <p className="text-sm text-muted-foreground">No applications yet.</p>
        ) : (
          <div className="space-y-3">
            {applications.map((app) => (
              <Link
                key={app.id}
                href={`/applications/${app.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {app.job.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {app.job.company} · {formatDateShort(app.createdAt)}
                  </p>
                </div>
                <Badge
                  className={getStatusColor(app.status)}
                  render={<span />}
                >
                  {app.status.replace(/_/g, " ")}
                </Badge>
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
