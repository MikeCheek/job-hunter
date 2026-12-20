"use client"

import { useRouter } from "next/navigation"
import { Star, ExternalLink, Building2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { cn, formatRelativeTime } from "@/lib/utils"

interface CompanyCardProps {
  company: {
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
  onToggleFavourite?: (id: string) => void
}

export function CompanyCard({ company, onToggleFavourite }: CompanyCardProps) {
  const router = useRouter()

  return (
    <Card
      className="cursor-pointer transition-shadow hover:shadow-md"
      onClick={() => router.push(`/companies/${company.id}`)}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            {company.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- arbitrary external logo / uploaded avatar URLs; next/image would need every domain whitelisted
              <img
                src={company.logoUrl}
                alt={company.name}
                className="size-10 rounded object-cover"
              />
            ) : (
              <div className="flex size-10 items-center justify-center rounded bg-muted">
                <Building2 className="size-5 text-muted-foreground" />
              </div>
            )}
            <div>
              <h3 className="text-base font-semibold">{company.name}</h3>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {company.industry && (
                  <Badge variant="secondary" className="text-xs">
                    {company.industry}
                  </Badge>
                )}
                {company.size && (
                  <Badge variant="outline" className="text-xs">
                    {company.size}
                  </Badge>
                )}
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={(e) => {
              e.stopPropagation()
              onToggleFavourite?.(company.id)
            }}
          >
            <Star
              className={cn(
                "size-4",
                company.isFavourite
                  ? "fill-yellow-400 text-yellow-400"
                  : "text-muted-foreground"
              )}
            />
          </Button>
        </div>

        <div className="mt-3 space-y-1 text-sm text-muted-foreground">
          {company.location && <p>{company.location}</p>}
          <div className="flex items-center justify-between">
            <span>{company.jobCount} tracked jobs</span>
            {company.newJobsCount > 0 && (
              <Badge className="bg-green-500 text-white text-xs">
                New jobs!
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {company.website && (
              <a
                href={company.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                Website <ExternalLink className="size-3" />
              </a>
            )}
            {company.careerPageUrl && (
              <a
                href={company.careerPageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                Careers <ExternalLink className="size-3" />
              </a>
            )}
          </div>
          <p className="text-xs">
            Last checked:{" "}
            {company.lastChecked
              ? formatRelativeTime(new Date(company.lastChecked))
              : "Never"}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
