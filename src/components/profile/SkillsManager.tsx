"use client"

import { useEffect, useState } from "react"
import { X, Plus } from "lucide-react"
import { toast } from "@/lib/toast"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface Skill {
  id: string
  name: string
  category?: string | null
  proficiency?: number | null
}

const CATEGORIES = [
  "Languages",
  "Frameworks",
  "Tools",
  "Soft Skills",
  "Domain Knowledge",
  "Other",
]

export function SkillsManager() {
  const [skills, setSkills] = useState<Skill[]>([])
  const [loading, setLoading] = useState(true)
  const [newSkillName, setNewSkillName] = useState("")
  const [newSkillCategory, setNewSkillCategory] = useState<string>("")
  const [newSkillProficiency, setNewSkillProficiency] = useState(3)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/profile/skills")
        if (!res.ok) throw new Error("Failed")
        const data: Skill[] = await res.json()
        setSkills(data)
      } catch {
        toast.error("Failed to load skills")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  async function addSkill() {
    if (!newSkillName.trim()) return
    setAdding(true)
    try {
      const res = await fetch("/api/profile/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newSkillName.trim(),
          category: newSkillCategory || undefined,
          proficiency: newSkillProficiency,
        }),
      })
      if (!res.ok) throw new Error("Failed")
      const skill: Skill = await res.json()
      setSkills((prev) => [...prev, skill])
      setNewSkillName("")
      setNewSkillCategory("")
      setNewSkillProficiency(3)
      toast.success("Skill added")
    } catch {
      toast.error("Failed to add skill")
    } finally {
      setAdding(false)
    }
  }

  async function deleteSkill(id: string) {
    try {
      const res = await fetch(`/api/profile/skills/${id}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setSkills((prev) => prev.filter((s) => s.id !== id))
      toast.success("Skill removed")
    } catch {
      toast.error("Failed to remove skill")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Skills</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-7 w-24 animate-pulse rounded-full bg-muted"
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {skills.length === 0 && (
              <p className="text-sm text-muted-foreground">No skills added yet.</p>
            )}
            {skills.map((skill) => (
              <Badge key={skill.id} variant="secondary" className="gap-1 py-1 pr-1">
                {skill.name}
                {skill.proficiency != null && (
                  <span className="ml-0.5 text-muted-foreground">
                    {"★".repeat(skill.proficiency)}
                    {"☆".repeat(5 - skill.proficiency)}
                  </span>
                )}
                <button
                  onClick={() => deleteSkill(skill.id)}
                  className="ml-1 rounded-full p-0.5 hover:bg-destructive/10 hover:text-destructive"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <div className="space-y-2">
            <Label htmlFor="skill-name">Skill Name</Label>
            <Input
              id="skill-name"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="e.g. React"
              onKeyDown={(e) => e.key === "Enter" && addSkill()}
            />
          </div>
          <div className="space-y-2">
            <Label>Category</Label>
            <Select
              value={newSkillCategory}
              onValueChange={(v) => v && setNewSkillCategory(v)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-3">
            <div className="space-y-2">
              <Label>Proficiency: {newSkillProficiency}</Label>
              <input
                type="range"
                min={1}
                max={5}
                value={newSkillProficiency}
                onChange={(e) =>
                  setNewSkillProficiency(Number(e.target.value))
                }
                className="w-full"
              />
            </div>
            <Button
              onClick={addSkill}
              disabled={!newSkillName.trim() || adding}
              size="icon"
            >
              <Plus className="size-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
