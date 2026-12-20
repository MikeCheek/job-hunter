"use client"

import { useEffect, useState, useMemo } from "react"
import { Plus, Pencil, Trash2, ExternalLink, GitBranch, Merge, AlertTriangle, Layers, Search, X } from "lucide-react"
import { toast } from "@/lib/toast"
import { stringSimilarity } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ProjectForm } from "./ProjectForm"

interface Project {
  id: string
  name: string
  description?: string | null
  url?: string | null
  repoUrl?: string | null
  technologies: string[]
  highlights: string[]
  source?: string | null
  groupName?: string | null
}

const DUPLICATE_THRESHOLD = 0.5

interface SimilarPair {
  a: Project
  b: Project
  score: number
}

export function ProjectsList() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [merging, setMerging] = useState<string | null>(null)
  const [similarityOpen, setSimilarityOpen] = useState(false)
  const [dismissedPairs, setDismissedPairs] = useState<Set<string>>(new Set())
  const [groupingId, setGroupingId] = useState<string | null>(null)
  const [groupChoice, setGroupChoice] = useState("")
  const [newGroupName, setNewGroupName] = useState("")

  useEffect(() => {
    fetchProjects()
  }, [])

  async function fetchProjects() {
    try {
      const res = await fetch("/api/profile/projects")
      if (!res.ok) throw new Error("Failed")
      const data: Project[] = await res.json()
      setProjects(data)
    } catch {
      toast.error("Failed to load projects")
    } finally {
      setLoading(false)
    }
  }

  async function handleSave(formData: {
    name: string
    description: string
    url: string
    repoUrl: string
    technologies: string[]
    highlights: string[]
    source: string
  }) {
    try {
      const method = editingId ? "PUT" : "POST"
      const url = editingId
        ? `/api/profile/projects/${editingId}`
        : "/api/profile/projects"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(editingId ? "Project updated" : "Project added")
      setShowForm(false)
      setEditingId(null)
      fetchProjects()
    } catch {
      toast.error("Failed to save project")
    }
  }

  // Passive per-card badge — flags each project against only the nearest
  // earlier one, so a pair is never flagged twice.
  const duplicateOf = useMemo(() => {
    const map = new Map<string, Project>()
    projects.forEach((p, i) => {
      for (let j = 0; j < i; j++) {
        const other = projects[j]
        const score = stringSimilarity(p.name, other.name)
        if (score >= DUPLICATE_THRESHOLD) {
          map.set(p.id, other)
          break
        }
      }
    })
    return map
  }, [projects])

  // Full pairwise scan across every project, for the explicit "Check
  // Similarities" review dialog — every potential match, not just one per
  // project.
  const allSimilarPairs = useMemo(() => {
    const pairs: SimilarPair[] = []
    for (let i = 0; i < projects.length; i++) {
      for (let j = i + 1; j < projects.length; j++) {
        const score = stringSimilarity(projects[i].name, projects[j].name)
        if (score >= DUPLICATE_THRESHOLD) {
          pairs.push({ a: projects[i], b: projects[j], score })
        }
      }
    }
    return pairs
      .filter((p) => !dismissedPairs.has(`${p.a.id}-${p.b.id}`))
      .sort((x, y) => y.score - x.score)
  }, [projects, dismissedPairs])

  const existingGroups = useMemo(() => {
    const names = new Set<string>()
    projects.forEach((p) => {
      if (p.groupName) names.add(p.groupName)
    })
    return Array.from(names)
  }, [projects])

  const groupedProjects = useMemo(() => {
    const groups = new Map<string, Project[]>()
    const ungrouped: Project[] = []
    projects.forEach((p) => {
      if (p.groupName) {
        if (!groups.has(p.groupName)) groups.set(p.groupName, [])
        groups.get(p.groupName)!.push(p)
      } else {
        ungrouped.push(p)
      }
    })
    return { groups, ungrouped }
  }, [projects])

  async function handleMerge(keep: Project, discard: Project) {
    setMerging(discard.id)
    try {
      const merged = {
        name: keep.name,
        description: keep.description || discard.description || "",
        url: keep.url || discard.url || "",
        repoUrl: keep.repoUrl || discard.repoUrl || "",
        technologies: Array.from(new Set([...keep.technologies, ...discard.technologies])),
        highlights: Array.from(new Set([...keep.highlights, ...discard.highlights])),
        source: keep.source || discard.source || "",
      }
      const res = await fetch(`/api/profile/projects/${keep.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(merged),
      })
      if (!res.ok) throw new Error("Failed")
      const delRes = await fetch(`/api/profile/projects/${discard.id}`, { method: "DELETE" })
      if (!delRes.ok) throw new Error("Failed")
      toast.success("Merged into one entry")
      fetchProjects()
    } catch {
      toast.error("Failed to merge — try editing manually instead")
    } finally {
      setMerging(null)
    }
  }

  function dismissPair(pair: SimilarPair) {
    setDismissedPairs((prev) => new Set(prev).add(`${pair.a.id}-${pair.b.id}`))
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/profile/projects/${id}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setProjects((prev) => prev.filter((p) => p.id !== id))
      toast.success("Project removed")
    } catch {
      toast.error("Failed to remove project")
    }
  }

  async function setProjectGroup(id: string, groupName: string | null) {
    try {
      const res = await fetch(`/api/profile/projects/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupName }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(groupName ? `Added to "${groupName}"` : "Removed from group")
      fetchProjects()
    } catch {
      toast.error("Failed to update group")
    } finally {
      setGroupingId(null)
      setGroupChoice("")
      setNewGroupName("")
    }
  }

  function confirmGrouping(projectId: string) {
    const name = groupChoice === "__new__" ? newGroupName.trim() : groupChoice
    if (!name) return
    setProjectGroup(projectId, name)
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    )
  }

  const editingProject = projects.find((p) => p.id === editingId)

  if (showForm || editingId) {
    return (
      <ProjectForm
        initialData={editingProject ? { ...editingProject, id: editingId!, description: editingProject.description ?? undefined, url: editingProject.url ?? undefined, repoUrl: editingProject.repoUrl ?? undefined, source: editingProject.source ?? undefined } : undefined}
        onSave={handleSave}
        onCancel={() => {
          setShowForm(false)
          setEditingId(null)
        }}
      />
    )
  }

  function renderProjectCard(project: Project, compact = false) {
    const dup = duplicateOf.get(project.id)
    return (
      <Card key={project.id}>
        {dup && (
          <div className="flex items-center justify-between gap-2 border-b bg-amber-500/5 px-4 py-2 text-xs">
            <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-500">
              <AlertTriangle className="size-3.5" />
              Looks similar to &quot;{dup.name}&quot;
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-xs gap-1"
              disabled={merging === project.id}
              onClick={() => handleMerge(dup, project)}
            >
              <Merge className="size-3" /> {merging === project.id ? "Merging..." : "Merge"}
            </Button>
          </div>
        )}
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <CardTitle>{project.name}</CardTitle>
              <div className="mt-1 flex flex-wrap gap-2">
                {project.url && (
                  <a
                    href={project.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    <ExternalLink className="size-3" /> Live
                  </a>
                )}
                {project.repoUrl && (
                  <a
                    href={project.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    <GitBranch className="size-3" /> Repo
                  </a>
                )}
              </div>
            </div>
            <div className="flex gap-1">
              {groupingId === project.id ? (
                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <Select value={groupChoice} onValueChange={(v) => v && setGroupChoice(v)}>
                    <SelectTrigger size="sm" className="h-7 text-xs w-40">
                      <SelectValue placeholder="Choose group..." />
                    </SelectTrigger>
                    <SelectContent>
                      {existingGroups.map((g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      ))}
                      <SelectItem value="__new__">+ New group...</SelectItem>
                    </SelectContent>
                  </Select>
                  {groupChoice === "__new__" && (
                    <Input
                      className="h-7 w-36 text-xs"
                      placeholder="Group name"
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      autoFocus
                    />
                  )}
                  <Button size="sm" className="h-7 text-xs" onClick={() => confirmGrouping(project.id)}>
                    Save
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setGroupingId(null)
                      setGroupChoice("")
                      setNewGroupName("")
                    }}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Group with other projects"
                  onClick={() => setGroupingId(project.id)}
                >
                  <Layers className="size-3.5" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setEditingId(project.id)}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => handleDelete(project.id)}
              >
                <Trash2 className="size-3.5 text-destructive" />
              </Button>
            </div>
          </div>
        </CardHeader>
        {!compact && (
          <CardContent className="space-y-2">
            {project.description && (
              <p className="text-sm">{project.description}</p>
            )}
            {project.technologies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {project.technologies.map((tech, i) => (
                  <Badge key={i} variant="outline">
                    {tech}
                  </Badge>
                ))}
              </div>
            )}
            {project.highlights.length > 0 && (
              <ul className="list-disc pl-5 text-sm">
                {project.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            )}
          </CardContent>
        )}
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setSimilarityOpen(true)}>
          <Search className="size-4" /> Check Similarities
        </Button>
        <Button onClick={() => setShowForm(true)}>
          <Plus className="size-4" /> Add Project
        </Button>
      </div>

      {projects.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No projects added yet.
          </CardContent>
        </Card>
      ) : (
        <>
          {Array.from(groupedProjects.groups.entries()).map(([groupName, members]) => (
            <div key={groupName} className="space-y-2 rounded-lg border-2 border-dashed p-3">
              <div className="flex items-center gap-2 px-1">
                <Layers className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium">{groupName}</span>
                <Badge variant="secondary" className="text-xs">
                  {members.length} projects
                </Badge>
              </div>
              <div className="space-y-2">
                {members.map((project) => (
                  <div key={project.id} className="relative">
                    {renderProjectCard(project, true)}
                    <button
                      type="button"
                      className="absolute bottom-2 right-2 text-xs text-muted-foreground hover:text-foreground underline"
                      onClick={() => setProjectGroup(project.id, null)}
                    >
                      Remove from group
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {groupedProjects.ungrouped.map((project) => renderProjectCard(project))}
        </>
      )}

      <Dialog open={similarityOpen} onOpenChange={setSimilarityOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Check Similarities</DialogTitle>
            <DialogDescription>
              Projects with closely matching names, across your whole list — merge duplicates or
              dismiss ones that just happen to sound alike.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-[50vh] overflow-y-auto">
            {allSimilarPairs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No similar projects found.
              </p>
            ) : (
              allSimilarPairs.map((pair) => (
                <div
                  key={`${pair.a.id}-${pair.b.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div className="min-w-0 text-sm">
                    <p className="truncate">
                      <span className="font-medium">{pair.a.name}</span>
                      {" ↔ "}
                      <span className="font-medium">{pair.b.name}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {Math.round(pair.score * 100)}% similar
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      disabled={merging === pair.b.id}
                      onClick={() => handleMerge(pair.a, pair.b)}
                    >
                      <Merge className="size-3" /> Merge
                    </Button>
                    <Button variant="ghost" size="sm" className="text-xs" onClick={() => dismissPair(pair)}>
                      Not a duplicate
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSimilarityOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
