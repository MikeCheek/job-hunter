"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "@/lib/toast"
import { RefreshCw, Trash2, ExternalLink, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { AddJobSourceDialog } from "@/components/jobs/AddJobSourceDialog"

interface JobSource {
  id: string
  name: string
  url: string
  lastFetchedAt: string | null
  lastJobCount: number
  lastError: string | null
  createdAt: string
}

export default function JobSourcesPage() {
  const [sources, setSources] = React.useState<JobSource[]>([])
  const [loading, setLoading] = React.useState(true)
  const [refreshingId, setRefreshingId] = React.useState<string | null>(null)

  const fetchSources = React.useCallback(async () => {
    try {
      const res = await fetch("/api/job-sources")
      const data = await res.json()
      setSources(Array.isArray(data) ? data : [])
    } catch {
      toast.error("Failed to load job sources")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      fetchSources()
    })
  }, [fetchSources])

  async function handleRefresh(source: JobSource) {
    setRefreshingId(source.id)
    try {
      const res = await fetch("/api/job-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: source.url, name: source.name }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to refresh this source")
      toast.success(`Refreshed — found ${data.jobsSaved} job${data.jobsSaved === 1 ? "" : "s"}`)
      fetchSources()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to refresh this source")
    } finally {
      setRefreshingId(null)
    }
  }

  async function handleDelete(source: JobSource) {
    if (!confirm(`Remove "${source.name}" as a job source? Jobs already found from it are kept.`)) return
    try {
      const res = await fetch(`/api/job-sources/${source.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed to remove this source")
      toast.success("Job source removed")
      fetchSources()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove this source")
    }
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Job Sources</h1>
          <p className="text-sm text-muted-foreground">
            Company career pages and other listing sources you&apos;ve added. Jobs found here are
            hidden from the main Jobs list by default — select &quot;Company Sources&quot; there, or
            search with it enabled, to see them alongside LinkedIn/Indeed results.
          </p>
        </div>
        <AddJobSourceDialog onAdded={fetchSources} />
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : sources.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No job sources added yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sources.map((source) => (
            <Card key={source.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate">{source.name}</CardTitle>
                    <CardDescription className="truncate">{source.url}</CardDescription>
                  </div>
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                    <ExternalLink className="size-4 text-muted-foreground" />
                  </a>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary">{source.lastJobCount} jobs found</Badge>
                  {source.lastError && <Badge variant="destructive">Last refresh failed</Badge>}
                  {source.lastFetchedAt && (
                    <span className="text-xs text-muted-foreground">
                      Last checked {new Date(source.lastFetchedAt).toLocaleString()}
                    </span>
                  )}
                </div>
                {source.lastError && (
                  <p className="text-xs text-destructive">{source.lastError}</p>
                )}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link href={`/jobs?jobSourceId=${source.id}`} />}
                  >
                    View Jobs
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleRefresh(source)}
                    disabled={refreshingId === source.id}
                  >
                    {refreshingId === source.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    Refresh
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => handleDelete(source)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
