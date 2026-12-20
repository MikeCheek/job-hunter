"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CompanyDetail } from "@/components/companies/CompanyDetail"

interface Job {
  id: string
  title: string
  url?: string | null
  location?: string | null
  postedDate?: string | null
  isNew: boolean
}

interface Company {
  id: string
  name: string
  website?: string | null
  careerPageUrl?: string | null
  logoUrl?: string | null
  industry?: string | null
  location?: string | null
  size?: string | null
  description?: string | null
  notes?: string | null
  isFavourite: boolean
  lastChecked?: string | null
  jobs: Job[]
}

export default function CompanyDetailPage({
  params,
}: {
  params: { id: string }
}) {
  const router = useRouter()
  const [company, setCompany] = React.useState<Company | null>(null)
  const [loading, setLoading] = React.useState(true)

  const fetchCompany = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/companies/${params.id}`)
      if (!res.ok) {
        router.push("/companies")
        return
      }
      const data = await res.json()
      setCompany(data)
    } finally {
      setLoading(false)
    }
  }, [params.id, router])

  React.useEffect(() => {
    fetchCompany()
  }, [fetchCompany])

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="text-sm text-muted-foreground">Loading...</div>
      </div>
    )
  }

  if (!company) return null

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => router.push("/companies")}
        className="gap-1.5"
      >
        <ArrowLeft className="size-4" />
        Back to Companies
      </Button>
      <CompanyDetail company={company} onUpdate={fetchCompany} />
    </div>
  )
}
