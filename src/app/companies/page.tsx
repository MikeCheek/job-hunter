"use client"

import * as React from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CompanyForm } from "@/components/companies/CompanyForm"
import { CompanyList } from "@/components/companies/CompanyList"

interface Company {
  id: string
  name: string
  industry?: string | null
  location?: string | null
  size?: string | null
  website?: string | null
  careerPageUrl?: string | null
  logoUrl?: string | null
  isFavourite: boolean
  lastChecked?: string | null
  createdAt: string
  jobCount: number
  newJobsCount: number
}

export default function CompaniesPage() {
  const [companies, setCompanies] = React.useState<Company[]>([])
  const [loading, setLoading] = React.useState(true)
  const [formOpen, setFormOpen] = React.useState(false)

  const fetchCompanies = React.useCallback(async () => {
    try {
      const res = await fetch("/api/companies")
      const data = await res.json()
      setCompanies(data)
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    fetchCompanies()
  }, [fetchCompanies])

  async function handleToggleFavourite(id: string) {
    const company = companies.find((c) => c.id === id)
    if (!company) return

    setCompanies((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, isFavourite: !c.isFavourite } : c
      )
    )

    await fetch(`/api/companies/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavourite: !company.isFavourite }),
    })
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            Track companies and monitor their job openings
          </p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-1.5 size-4" />
          Add Company
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-12">
          <div className="text-sm text-muted-foreground">Loading...</div>
        </div>
      ) : (
        <CompanyList
          companies={companies}
          onToggleFavourite={handleToggleFavourite}
        />
      )}

      <CompanyForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSuccess={fetchCompanies}
      />
    </div>
  )
}
