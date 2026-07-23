"use client"

import * as React from "react"
import { Search, Star, SlidersHorizontal } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CompanyCard } from "./CompanyCard"
import { cn } from "@/lib/utils"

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
  jobCount: number
  newJobsCount: number
}

interface CompanyListProps {
  companies: Company[]
  onToggleFavourite?: (id: string) => void
}

type SortKey = "name" | "date" | "jobs"

export function CompanyList({ companies, onToggleFavourite }: CompanyListProps) {
  const [search, setSearch] = React.useState("")
  const [favouriteOnly, setFavouriteOnly] = React.useState(false)
  const [industryFilter, setIndustryFilter] = React.useState<string>("all")
  const [sortBy, setSortBy] = React.useState<SortKey>("name")

  const industries = React.useMemo(() => {
    const set = new Set<string>()
    companies.forEach((c) => {
      if (c.industry) set.add(c.industry)
    })
    return Array.from(set).sort()
  }, [companies])

  const filtered = React.useMemo(() => {
    let result = [...companies]

    if (favouriteOnly) {
      result = result.filter((c) => c.isFavourite)
    }

    if (industryFilter !== "all") {
      result = result.filter((c) => c.industry === industryFilter)
    }

    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((c) => c.name.toLowerCase().includes(q))
    }

    result.sort((a, b) => {
      if (a.isFavourite !== b.isFavourite) return a.isFavourite ? -1 : 1
      switch (sortBy) {
        case "name":
          return a.name.localeCompare(b.name)
        case "date":
          return 0
        case "jobs":
          return b.jobCount - a.jobCount
        default:
          return 0
      }
    })

    return result
  }, [companies, favouriteOnly, industryFilter, search, sortBy])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search companies..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Button
          variant={favouriteOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setFavouriteOnly(!favouriteOnly)}
          className="gap-1.5"
        >
          <Star className={cn("size-3.5", favouriteOnly && "fill-current")} />
          Favourites
        </Button>

        <Select value={industryFilter} onValueChange={(v) => v && setIndustryFilter(v)}>
          <SelectTrigger className="w-[160px]">
            <SlidersHorizontal className="mr-1.5 size-3.5" />
            <SelectValue placeholder="Industry" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Industries</SelectItem>
            {industries.map((ind) => (
              <SelectItem key={ind} value={ind}>
                {ind}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={sortBy} onValueChange={(v) => v && setSortBy(v as SortKey)}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name">Name</SelectItem>
            <SelectItem value="date">Date Added</SelectItem>
            <SelectItem value="jobs">Number of Jobs</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center">
          <Building2 className="mb-3 size-10 text-muted-foreground" />
          <h3 className="text-lg font-medium">No companies found</h3>
          <p className="text-sm text-muted-foreground">
            {search || favouriteOnly || industryFilter !== "all"
              ? "Try adjusting your filters"
              : "Add your first company to start tracking"}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((company) => (
            <CompanyCard
              key={company.id}
              company={company}
              onToggleFavourite={onToggleFavourite}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function Building2(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
      <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
      <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
      <path d="M10 6h4" />
      <path d="M10 10h4" />
      <path d="M10 14h4" />
      <path d="M10 18h4" />
    </svg>
  )
}
