"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { PageContainer } from "@/components/layout/PageContainer"
import { Button } from "@/components/ui/button"
import { Loader2, Search } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { formatRelativeTime } from "@/lib/utils"

interface PastSearch {
  id: string
  status: string
  stage: string | null
  keywords: string[]
  locations: string[]
  totalJobs: number
  createdAt: string
}

export default function SearchesPage() {
  const [searches, setSearches] = useState<PastSearch[] | null>(null)

  useEffect(() => {
    const load = () =>
      fetch("/api/research-tasks")
        .then((res) => (res.ok ? res.json() : []))
        .then(setSearches)
        .catch(() => setSearches((prev) => prev ?? []))
    load()
    const timer = setInterval(load, 10_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <PageContainer
      title="Searches"
      description="Review the results and status of your last 20 searches."
      className="max-w-4xl"
      actions={
        <Button render={<Link href="/jobs" />} nativeButton={false}>
          <Search /> New search
        </Button>
      }
    >
      {searches === null && <Loader2 className="size-5 animate-spin text-muted-foreground" />}
      {searches?.length === 0 && <p className="text-muted-foreground">No searches yet.</p>}
      {searches?.map((search) => (
        <Link key={search.id} href={`/searches/${search.id}`} className="block">
          <Card className="transition-colors hover:bg-muted/40">
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 wrap-break-word">
                <p className="font-medium">{search.keywords.join(", ")}</p>
                <p className="text-sm text-muted-foreground">
                  {`${search.locations.join("; ") || "Anywhere"} · ${formatRelativeTime(new Date(search.createdAt))}`}
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm">
                {search.status === "running" ? (
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" /> {search.stage ?? "Searching…"}
                  </span>
                ) : (
                  search.status !== "completed" && <Badge variant="outline">{search.status}</Badge>
                )}
                <Badge variant="secondary">{`${search.totalJobs} job${search.totalJobs === 1 ? "" : "s"}`}</Badge>
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </PageContainer>
  )
}
