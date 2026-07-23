"use client"

import { AlertCircle, CheckCircle2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

export interface ProfileCompletionData {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  location?: string
  summary?: string
  skillsCount?: number
  experiencesCount?: number
  projectsCount?: number
  educationCount?: number
  certificationsCount?: number
}

interface CompletionItem {
  label: string
  done: boolean
  required: boolean
  tab: string
}

export function computeCompletionItems(data: ProfileCompletionData | null): CompletionItem[] {
  if (!data) {
    return [
      { label: "Full name", done: false, required: true, tab: "basic" },
      { label: "Email address", done: false, required: true, tab: "basic" },
      { label: "Professional summary", done: false, required: true, tab: "basic" },
      { label: "At least one skill", done: false, required: true, tab: "skills" },
      { label: "At least one work experience", done: false, required: true, tab: "experience" },
      { label: "Phone number", done: false, required: false, tab: "basic" },
      { label: "Location", done: false, required: false, tab: "basic" },
      { label: "At least one education entry", done: false, required: false, tab: "education" },
      { label: "At least one project", done: false, required: false, tab: "projects" },
    ]
  }

  return [
    // Required: these directly affect how good AI-generated CVs/cover
    // letters and job matching can be — without them the platform is
    // working with far less to tailor content around.
    { label: "Full name", done: Boolean(data.firstName), required: true, tab: "basic" },
    { label: "Email address", done: Boolean(data.email), required: true, tab: "basic" },
    { label: "Professional summary", done: Boolean(data.summary), required: true, tab: "basic" },
    { label: "At least one skill", done: (data.skillsCount ?? 0) > 0, required: true, tab: "skills" },
    {
      label: "At least one work experience",
      done: (data.experiencesCount ?? 0) > 0,
      required: true,
      tab: "experience",
    },
    // Recommended: improve results but the platform still functions
    // reasonably without them.
    { label: "Phone number", done: Boolean(data.phone), required: false, tab: "basic" },
    { label: "Location", done: Boolean(data.location), required: false, tab: "basic" },
    {
      label: "At least one education entry",
      done: (data.educationCount ?? 0) > 0,
      required: false,
      tab: "education",
    },
    { label: "At least one project", done: (data.projectsCount ?? 0) > 0, required: false, tab: "projects" },
  ]
}

export function ProfileCompletionCard({
  data,
  onNavigateToTab,
}: {
  data: ProfileCompletionData | null
  onNavigateToTab?: (tab: string) => void
}) {
  const items = computeCompletionItems(data)
  const completed = items.filter((i) => i.done).length
  const percentage = Math.round((completed / items.length) * 100)
  const missingRequired = items.filter((i) => i.required && !i.done)
  const missingRecommended = items.filter((i) => !i.required && !i.done)

  return (
    <Card>
      {percentage < 100 ? <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Profile Completion</CardTitle>
            <CardDescription>
              Complete the required fields to get the best results from CV generation and job matching.
            </CardDescription>
          </div>
          <span className="text-2xl font-semibold tabular-nums">{percentage}%</span>
        </div>
      </CardHeader> : <></>}
      <CardContent className="space-y-4">
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${percentage === 100 ? "bg-green-600" : percentage >= 60 ? "bg-primary" : "bg-amber-500"
              }`}
            style={{ width: `${percentage}%` }}
          />
        </div>

        {missingRequired.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-destructive flex items-center gap-1.5">
              <AlertCircle className="size-3.5" />
              Required for best performance
            </p>
            <div className="flex flex-wrap gap-1.5">
              {missingRequired.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigateToTab?.(item.tab)}
                  className="text-left"
                >
                  <Badge
                    variant="outline"
                    className="text-xs border-destructive/40 text-destructive hover:bg-destructive/10 cursor-pointer"
                  >
                    {item.label}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        )}

        {missingRecommended.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Recommended</p>
            <div className="flex flex-wrap gap-1.5">
              {missingRecommended.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigateToTab?.(item.tab)}
                  className="text-left"
                >
                  <Badge variant="outline" className="text-xs cursor-pointer hover:bg-muted">
                    {item.label}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        )}

        {missingRequired.length === 0 && missingRecommended.length === 0 && (
          <p className="text-sm text-green-600 flex items-center gap-1.5">
            <CheckCircle2 className="size-4" />
            Your profile is fully filled in.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
