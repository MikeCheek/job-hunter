"use client"

import { useState, useEffect, useMemo } from "react"
import { ExternalLink, GitBranch, Briefcase, GraduationCap, Merge } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { stringSimilarity } from "@/lib/utils"

export interface SyncProjectItem {
  name: string
  description?: string
  url?: string
  repoUrl?: string
  readme?: string
  technologies?: string[]
  source?: string
  media?: string[]
}

export interface SyncExperienceItem {
  position: string
  company: string
  dateRange?: string
  current?: boolean
  description?: string
  companyDescription?: string
}

export interface SyncEducationItem {
  institution: string
  degree: string
  field?: string
  dateRange?: string
}

export interface ExistingProject {
  id: string
  name: string
}

export interface ExistingExperience {
  id: string
  position: string
  company: string
}

export interface ExistingEducation {
  id: string
  institution: string
  degree: string
}

// "skip" = don't import; "add" = create a new entry; any other string is
// the id of an existing entry to merge into instead of creating a new one.
type ItemAction = "skip" | "add" | string

const DUPLICATE_THRESHOLD = 0.5

interface SyncReviewModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: SyncProjectItem[]
  skills: string[]
  experiences?: SyncExperienceItem[]
  education?: SyncEducationItem[]
  existingProjects?: ExistingProject[]
  existingExperiences?: ExistingExperience[]
  existingEducation?: ExistingEducation[]
  sourceLabel: string
  onImport: (selected: {
    projects: SyncProjectItem[]
    skills: string[]
    experiences: SyncExperienceItem[]
    education: SyncEducationItem[]
    merges: Array<{ type: "project" | "experience" | "education"; existingId: string; data: unknown }>
  }) => void
  isImporting?: boolean
}

function findBestMatch<T>(
  needle: string,
  haystack: T[],
  getLabel: (item: T) => string
): { item: T; score: number } | null {
  let best: { item: T; score: number } | null = null
  for (const item of haystack) {
    const score = stringSimilarity(needle, getLabel(item))
    if (score >= DUPLICATE_THRESHOLD && (!best || score > best.score)) {
      best = { item, score }
    }
  }
  return best
}

export function SyncReviewModal({
  open,
  onOpenChange,
  projects,
  skills,
  experiences = [],
  education = [],
  existingProjects = [],
  existingExperiences = [],
  existingEducation = [],
  sourceLabel,
  onImport,
  isImporting = false,
}: SyncReviewModalProps) {
  const [selectedSkills, setSelectedSkills] = useState<Set<string>>(new Set())
  const [projectActions, setProjectActions] = useState<Map<number, ItemAction>>(new Map())
  const [experienceActions, setExperienceActions] = useState<Map<number, ItemAction>>(new Map())
  const [educationActions, setEducationActions] = useState<Map<number, ItemAction>>(new Map())

  const projectMatches = useMemo(
    () => projects.map((p) => findBestMatch(p.name, existingProjects, (e) => e.name)),
    [projects, existingProjects]
  )
  const experienceMatches = useMemo(
    () =>
      experiences.map((exp) =>
        findBestMatch(`${exp.position} ${exp.company}`, existingExperiences, (e) => `${e.position} ${e.company}`)
      ),
    [experiences, existingExperiences]
  )
  const educationMatches = useMemo(
    () =>
      education.map((edu) =>
        findBestMatch(`${edu.institution} ${edu.degree}`, existingEducation, (e) => `${e.institution} ${e.degree}`)
      ),
    [education, existingEducation]
  )

  // Default: items with a likely duplicate default to "merge", everything
  // else defaults to "add". Runs fresh whenever a new set of results comes in.
  useEffect(() => {
    if (!open) return
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      setSelectedSkills(new Set(skills))
      setProjectActions(
        new Map(projects.map((_, i) => [i, projectMatches[i] ? projectMatches[i]!.item.id : "add"]))
      )
      setExperienceActions(
        new Map(experiences.map((_, i) => [i, experienceMatches[i] ? experienceMatches[i]!.item.id : "add"]))
      )
      setEducationActions(
        new Map(education.map((_, i) => [i, educationMatches[i] ? educationMatches[i]!.item.id : "add"]))
      )
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projects, skills, experiences, education])

  function toggleSkill(skill: string) {
    setSelectedSkills((prev) => {
      const next = new Set(prev)
      if (next.has(skill)) next.delete(skill)
      else next.add(skill)
      return next
    })
  }

  function handleImport() {
    const newProjects: SyncProjectItem[] = []
    const newExperiences: SyncExperienceItem[] = []
    const newEducation: SyncEducationItem[] = []
    const merges: Array<{ type: "project" | "experience" | "education"; existingId: string; data: unknown }> = []

    projects.forEach((p, i) => {
      const action = projectActions.get(i) ?? "add"
      if (action === "skip") return
      if (action === "add") newProjects.push(p)
      else merges.push({ type: "project", existingId: action, data: p })
    })
    experiences.forEach((exp, i) => {
      const action = experienceActions.get(i) ?? "add"
      if (action === "skip") return
      if (action === "add") newExperiences.push(exp)
      else merges.push({ type: "experience", existingId: action, data: exp })
    })
    education.forEach((edu, i) => {
      const action = educationActions.get(i) ?? "add"
      if (action === "skip") return
      if (action === "add") newEducation.push(edu)
      else merges.push({ type: "education", existingId: action, data: edu })
    })

    onImport({
      projects: newProjects,
      skills: skills.filter((s) => selectedSkills.has(s)),
      experiences: newExperiences,
      education: newEducation,
      merges,
    })
  }

  function ActionSelect({
    value,
    onChange,
    matchId,
    matchLabel,
  }: {
    value: ItemAction
    onChange: (v: ItemAction) => void
    matchId: string | null
    matchLabel: string | null
  }) {
    return (
      <Select value={value} onValueChange={(v) => v && onChange(v)}>
        <SelectTrigger className="h-7 text-xs w-auto" onClick={(e) => e.stopPropagation()}>
          <SelectValue>
            {(v: ItemAction) => {
              if (v === "add") return "Add as new"
              if (v === "skip") return "Skip"
              if (v === matchId) return `Merge with "${matchLabel}"`
              return v
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {matchId && (
            <SelectItem value={matchId}>Merge with &quot;{matchLabel}&quot;</SelectItem>
          )}
          <SelectItem value="add">Add as new</SelectItem>
          <SelectItem value="skip">Skip</SelectItem>
        </SelectContent>
      </Select>
    )
  }

  const totalToImport =
    Array.from(projectActions.values()).filter((a) => a !== "skip").length +
    selectedSkills.size +
    Array.from(experienceActions.values()).filter((a) => a !== "skip").length +
    Array.from(educationActions.values()).filter((a) => a !== "skip").length

  const nothingFound =
    projects.length === 0 && skills.length === 0 && experiences.length === 0 && education.length === 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Review {sourceLabel} results</DialogTitle>
          <DialogDescription>
            Choose what to add to your profile — nothing is saved until you confirm. Items that
            look similar to something already in your profile default to merging instead of
            creating a duplicate.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[55vh] pr-4">
          <div className="space-y-4">
            {experiences.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Work Experience</p>
                {experiences.map((exp, i) => {
                  const match = experienceMatches[i]
                  const action = experienceActions.get(i) ?? "add"
                  return (
                    <div key={`${exp.position}-${i}`} className="rounded-lg border p-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Briefcase className="size-3.5 text-muted-foreground" />
                            <span className="font-medium text-sm">{exp.position}</span>
                            <span className="text-xs text-muted-foreground">at {exp.company}</span>
                            {match && (
                              <Badge variant="outline" className="text-xs gap-1">
                                <Merge className="size-3" /> possible duplicate
                              </Badge>
                            )}
                          </div>
                          {exp.dateRange && <p className="text-xs text-muted-foreground">{exp.dateRange}</p>}
                          {exp.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">{exp.description}</p>
                          )}
                        </div>
                        <ActionSelect
                          value={action}
                          onChange={(v) =>
                            setExperienceActions((prev) => new Map(prev).set(i, v))
                          }
                          matchId={match ? match.item.id : null}
                          matchLabel={match ? `${match.item.position} at ${match.item.company}` : null}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {education.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Education</p>
                {education.map((edu, i) => {
                  const match = educationMatches[i]
                  const action = educationActions.get(i) ?? "add"
                  return (
                    <div key={`${edu.institution}-${i}`} className="rounded-lg border p-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <GraduationCap className="size-3.5 text-muted-foreground" />
                            <span className="font-medium text-sm">{edu.institution}</span>
                            {match && (
                              <Badge variant="outline" className="text-xs gap-1">
                                <Merge className="size-3" /> possible duplicate
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {edu.degree}
                            {edu.field ? ` — ${edu.field}` : ""}
                          </p>
                          {edu.dateRange && <p className="text-xs text-muted-foreground">{edu.dateRange}</p>}
                        </div>
                        <ActionSelect
                          value={action}
                          onChange={(v) =>
                            setEducationActions((prev) => new Map(prev).set(i, v))
                          }
                          matchId={match ? match.item.id : null}
                          matchLabel={match ? `${match.item.institution} — ${match.item.degree}` : null}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {projects.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Projects</p>
                {projects.map((project, i) => {
                  const match = projectMatches[i]
                  const action = projectActions.get(i) ?? "add"
                  return (
                    <div key={`${project.name}-${i}`} className="rounded-lg border p-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm">{project.name}</span>
                            {project.repoUrl && (
                              <a
                                href={project.repoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <GitBranch className="size-3.5" />
                              </a>
                            )}
                            {project.url && (
                              <a
                                href={project.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <ExternalLink className="size-3.5" />
                              </a>
                            )}
                            {match && (
                              <Badge variant="outline" className="text-xs gap-1">
                                <Merge className="size-3" /> possible duplicate
                              </Badge>
                            )}
                          </div>
                          {project.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">{project.description}</p>
                          )}
                          {project.media && project.media.length > 0 && (
                            <div className="flex gap-1.5 pt-1">
                              {project.media.slice(0, 4).map((src, mi) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img key={mi} src={src} alt="" className="size-10 rounded object-cover border" />
                              ))}
                            </div>
                          )}
                          {project.technologies && project.technologies.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {project.technologies.slice(0, 6).map((t) => (
                                <Badge key={t} variant="secondary" className="text-xs">
                                  {t}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        <ActionSelect
                          value={action}
                          onChange={(v) => setProjectActions((prev) => new Map(prev).set(i, v))}
                          matchId={match ? match.item.id : null}
                          matchLabel={match ? match.item.name : null}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {skills.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Skills ({selectedSkills.size} of {skills.length} selected)</p>
                <div className="flex flex-wrap gap-2">
                  {skills.map((skill) => {
                    const isSelected = selectedSkills.has(skill)
                    return (
                      <button
                        type="button"
                        key={skill}
                        onClick={() => toggleSkill(skill)}
                        className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                          isSelected
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-muted text-muted-foreground border-transparent"
                        }`}
                      >
                        {skill}
                      </button>
                    )
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  Skills are matched by exact name automatically — no duplicates possible here.
                </p>
              </div>
            )}

            {nothingFound && (
              <p className="text-sm text-muted-foreground text-center py-6">
                Nothing was found to import.
              </p>
            )}
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleImport} disabled={isImporting || totalToImport === 0}>
            {isImporting ? "Importing..." : `Import (${totalToImport})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
