"use client"

import { useState, useEffect } from "react"
import { GitBranch, Globe, Database, Loader2, CheckCircle, Link2, AlertTriangle } from "lucide-react"
import { toast } from "@/lib/toast"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  SyncReviewModal,
  type SyncProjectItem,
  type SyncExperienceItem,
  type SyncEducationItem,
  type ExistingProject,
  type ExistingExperience,
  type ExistingEducation,
} from "./SyncReviewModal"

interface SyncResult {
  type: string
  username?: string
  name?: string
  items?: number
  skills?: string[]
  projects?: number
  experiences?: number
  education?: number
  bio?: string
  raw?: {
    projects?: SyncProjectItem[]
    skills?: string[]
    experiences?: SyncExperienceItem[]
    education?: SyncEducationItem[]
  }
}

export function ExternalSyncPanel() {
  const [githubUsername, setGithubUsername] = useState("")
  const [kaggleUsername, setKaggleUsername] = useState("")
  const [portfolioUrl, setPortfolioUrl] = useState("")

  const [syncingGithub, setSyncingGithub] = useState(false)
  const [syncingKaggle, setSyncingKaggle] = useState(false)
  const [syncingPortfolio, setSyncingPortfolio] = useState(false)
  const [syncingLinkedin, setSyncingLinkedin] = useState(false)
  const [importingExport, setImportingExport] = useState(false)
  const [positionsFile, setPositionsFile] = useState<File | null>(null)
  const [educationFile, setEducationFile] = useState<File | null>(null)
  const [skillsFile, setSkillsFile] = useState<File | null>(null)

  const [reviewModal, setReviewModal] = useState<{
    open: boolean
    sourceLabel: string
    projects: SyncProjectItem[]
    skills: string[]
    experiences: SyncExperienceItem[]
    education: SyncEducationItem[]
  }>({ open: false, sourceLabel: "", projects: [], skills: [], experiences: [], education: [] })
  const [lastResults, setLastResults] = useState<Record<string, SyncResult | null>>({
    github: null,
    kaggle: null,
    portfolio: null,
    linkedin: null,
  })
  const [importing, setImporting] = useState(false)
  const [existing, setExisting] = useState<{
    projects: ExistingProject[]
    experiences: ExistingExperience[]
    education: ExistingEducation[]
  }>({ projects: [], experiences: [], education: [] })

  useEffect(() => {
    async function fetchExisting() {
      try {
        const [projectsRes, experiencesRes, educationRes] = await Promise.all([
          fetch("/api/profile/projects"),
          fetch("/api/profile/experience"),
          fetch("/api/profile/education"),
        ])
        const [projects, experiences, education] = await Promise.all([
          projectsRes.ok ? projectsRes.json() : [],
          experiencesRes.ok ? experiencesRes.json() : [],
          educationRes.ok ? educationRes.json() : [],
        ])
        setExisting({ projects, experiences, education })
      } catch {
        // Duplicate detection just won't have anything to compare against
      }
    }
    fetchExisting()
  }, [])

  function openReview(sourceLabel: string, data: SyncResult) {
    setReviewModal({
      open: true,
      sourceLabel,
      projects: data.raw?.projects || [],
      skills: data.raw?.skills || [],
      experiences: data.raw?.experiences || [],
      education: data.raw?.education || [],
    })
  }

  async function syncGithub() {
    setSyncingGithub(true)
    try {
      const res = await fetch("/api/profile/sync/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: githubUsername.trim() || undefined }),
      })
      const data: SyncResult & { error?: string } = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to sync GitHub")
      setLastResults((prev) => ({ ...prev, github: data }))
      toast.success(`GitHub synced${data.username ? ` as ${data.username}` : ""}`)
      openReview("GitHub", data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sync GitHub")
    } finally {
      setSyncingGithub(false)
    }
  }

  async function syncKaggle() {
    setSyncingKaggle(true)
    try {
      const res = await fetch("/api/profile/sync/kaggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: kaggleUsername.trim() || undefined }),
      })
      const data: SyncResult & { error?: string; usedApi?: boolean } = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to sync Kaggle")
      setLastResults((prev) => ({ ...prev, kaggle: data }))
      if (!data.usedApi) {
        toast.warning(
          "Synced via page scraping (no Kaggle API key configured in Settings) — results may be incomplete."
        )
      } else {
        toast.success("Kaggle synced successfully")
      }
      openReview("Kaggle", data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sync Kaggle")
    } finally {
      setSyncingKaggle(false)
    }
  }

  async function syncPortfolio() {
    if (!portfolioUrl.trim()) return
    setSyncingPortfolio(true)
    try {
      const res = await fetch("/api/profile/sync/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: portfolioUrl.trim() }),
      })
      const data: SyncResult & { error?: string } = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to sync portfolio")
      setLastResults((prev) => ({ ...prev, portfolio: data }))
      toast.success("Portfolio synced successfully")
      openReview("Portfolio", data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sync portfolio")
    } finally {
      setSyncingPortfolio(false)
    }
  }

  async function syncLinkedin() {
    setSyncingLinkedin(true)
    try {
      const res = await fetch("/api/profile/sync/linkedin", { method: "POST" })
      const data: SyncResult & { error?: string } = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to sync LinkedIn")
      setLastResults((prev) => ({ ...prev, linkedin: data }))
      toast.success("LinkedIn synced successfully")
      openReview("LinkedIn", data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sync LinkedIn", {
        duration: 8000,
      })
    } finally {
      setSyncingLinkedin(false)
    }
  }

  async function importLinkedinExport() {
    if (!positionsFile && !educationFile && !skillsFile) {
      toast.error("Choose at least one CSV file from your LinkedIn data export")
      return
    }
    setImportingExport(true)
    try {
      const formData = new FormData()
      if (positionsFile) formData.append("positions", positionsFile)
      if (educationFile) formData.append("education", educationFile)
      if (skillsFile) formData.append("skills", skillsFile)

      const res = await fetch("/api/profile/sync/linkedin/import", {
        method: "POST",
        body: formData,
      })
      const data: SyncResult & { error?: string } = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to import LinkedIn export")
      setLastResults((prev) => ({ ...prev, linkedin: data }))
      toast.success("LinkedIn export imported")
      openReview("LinkedIn export", data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import LinkedIn export")
    } finally {
      setImportingExport(false)
    }
  }

  async function handleImport(selected: {
    projects: SyncProjectItem[]
    skills: string[]
    experiences: SyncExperienceItem[]
    education: SyncEducationItem[]
    merges: Array<{ type: "project" | "experience" | "education"; existingId: string; data: unknown }>
  }) {
    setImporting(true)
    try {
      const res = await fetch("/api/profile/sync/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selected }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to import")
      const parts = [
        data.projectsCreated ? `${data.projectsCreated} project(s)` : null,
        data.skillsUpserted ? `${data.skillsUpserted} skill(s)` : null,
        data.experiencesCreated ? `${data.experiencesCreated} experience(s)` : null,
        data.educationCreated ? `${data.educationCreated} education entr(y/ies)` : null,
        data.merged ? `${data.merged} merged` : null,
      ].filter(Boolean)
      toast.success(parts.length ? `Added ${parts.join(", ")} to your profile` : "Nothing was added")
      setReviewModal((prev) => ({ ...prev, open: false }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import")
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="size-5" /> LinkedIn
          </CardTitle>
          <CardDescription>
            Sync education, work experience, company context, and featured projects.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-sm font-medium">Import from your data export (reliable)</p>
            <p className="text-xs text-muted-foreground">
              LinkedIn → Settings → Get a copy of your data → download the archive, unzip it, and
              upload the CSVs below. This is the only way to reliably get your full profile — see
              below for why direct syncing usually can&apos;t.
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Positions.csv</label>
                <Input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setPositionsFile(e.target.files?.[0] || null)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Education.csv</label>
                <Input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setEducationFile(e.target.files?.[0] || null)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Skills.csv</label>
                <Input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setSkillsFile(e.target.files?.[0] || null)}
                  className="text-xs"
                />
              </div>
            </div>
            <Button
              onClick={importLinkedinExport}
              disabled={importingExport || (!positionsFile && !educationFile && !skillsFile)}
              size="sm"
            >
              {importingExport ? <Loader2 className="size-4 animate-spin" /> : "Import CSVs"}
            </Button>
          </div>

          <div className="space-y-2">
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">
              <AlertTriangle className="size-3.5 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Direct sync (below) uses the LinkedIn URL saved in Basic Info, but LinkedIn
                requires being logged in to view full profile details for any visitor after just a
                couple of page views — this is normal LinkedIn behavior, not specific to this app.
                It will likely return little or nothing for most profiles; use the export above
                instead for reliable results.
              </span>
            </div>
            <Button onClick={syncLinkedin} disabled={syncingLinkedin} variant="outline" size="sm">
              {syncingLinkedin ? <Loader2 className="size-4 animate-spin" /> : "Try direct sync anyway"}
            </Button>
          </div>

          {lastResults.linkedin && (
            <div className="rounded-lg border bg-muted/50 p-3 text-sm space-y-1">
              <p className="flex items-center gap-1.5 font-medium">
                <CheckCircle className="size-4 text-green-600" /> Synced
              </p>
              <p className="text-xs text-muted-foreground">
                {lastResults.linkedin.experiences ?? 0} experience entries,{" "}
                {lastResults.linkedin.education ?? 0} education entries,{" "}
                {lastResults.linkedin.projects ?? 0} projects found
              </p>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                onClick={() => openReview("LinkedIn", lastResults.linkedin!)}
              >
                Review and import again
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="size-5" /> GitHub
          </CardTitle>
          <CardDescription>
            Sync your GitHub repositories and languages as skills. If a GitHub token is configured
            in Settings, your username is detected automatically — otherwise enter it below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={githubUsername}
              onChange={(e) => setGithubUsername(e.target.value)}
              placeholder="GitHub username (optional if a token is set in Settings)"
            />
            <Button onClick={syncGithub} disabled={syncingGithub}>
              {syncingGithub ? <Loader2 className="size-4 animate-spin" /> : "Sync"}
            </Button>
          </div>
          {lastResults.github && (
            <div className="rounded-lg border bg-muted/50 p-3 text-sm space-y-1">
              <p className="flex items-center gap-1.5 font-medium">
                <CheckCircle className="size-4 text-green-600" /> Synced
                {lastResults.github.username ? ` as ${lastResults.github.username}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {lastResults.github.projects ?? 0} repositories found
              </p>
              {lastResults.github.skills && lastResults.github.skills.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {lastResults.github.skills.map((s) => (
                    <Badge key={s} variant="outline" className="text-xs">
                      {s}
                    </Badge>
                  ))}
                </div>
              )}
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                onClick={() => openReview("GitHub", lastResults.github!)}
              >
                Review and import again
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="size-5" /> Kaggle
          </CardTitle>
          <CardDescription>
            Sync Kaggle notebooks, datasets, and competitions. Kaggle&apos;s API requires a
            username + key pair together (unlike GitHub&apos;s single token) — configure both in
            Settings for full results, or enter your username here for a best-effort page scrape.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={kaggleUsername}
              onChange={(e) => setKaggleUsername(e.target.value)}
              placeholder="Kaggle username (optional if set in Settings)"
            />
            <Button onClick={syncKaggle} disabled={syncingKaggle}>
              {syncingKaggle ? <Loader2 className="size-4 animate-spin" /> : "Sync"}
            </Button>
          </div>
          {lastResults.kaggle && (
            <div className="rounded-lg border bg-muted/50 p-3 text-sm space-y-1">
              <p className="flex items-center gap-1.5 font-medium">
                <CheckCircle className="size-4 text-green-600" /> Synced
              </p>
              <p className="text-xs text-muted-foreground">
                {lastResults.kaggle.items ?? 0} items found
              </p>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                onClick={() => openReview("Kaggle", lastResults.kaggle!)}
              >
                Review and import again
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="size-5" /> Portfolio
          </CardTitle>
          <CardDescription>
            Sync your personal portfolio website
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://your-portfolio.com"
            />
            <Button
              onClick={syncPortfolio}
              disabled={!portfolioUrl.trim() || syncingPortfolio}
            >
              {syncingPortfolio ? <Loader2 className="size-4 animate-spin" /> : "Sync"}
            </Button>
          </div>
          {lastResults.portfolio && (
            <div className="rounded-lg border bg-muted/50 p-3 text-sm space-y-1">
              <p className="flex items-center gap-1.5 font-medium">
                <CheckCircle className="size-4 text-green-600" /> Synced
              </p>
              <p className="text-xs text-muted-foreground">
                {lastResults.portfolio.projects ?? 0} projects found
              </p>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                onClick={() => openReview("Portfolio", lastResults.portfolio!)}
              >
                Review and import again
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <SyncReviewModal
        open={reviewModal.open}
        onOpenChange={(open) => setReviewModal((prev) => ({ ...prev, open }))}
        sourceLabel={reviewModal.sourceLabel}
        projects={reviewModal.projects}
        skills={reviewModal.skills}
        experiences={reviewModal.experiences}
        education={reviewModal.education}
        existingProjects={existing.projects}
        existingExperiences={existing.experiences}
        existingEducation={existing.education}
        onImport={handleImport}
        isImporting={importing}
      />
    </div>
  )
}
