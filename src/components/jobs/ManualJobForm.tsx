"use client"

import { useState } from "react"
import { Plus, Trash2, Loader2, Link2 } from "lucide-react"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface ManualJobFormProps {
  onSubmit: (data: ManualJobFormData) => void
  isLoading?: boolean
}

export interface ManualJobFormData {
  title: string
  company: string
  location: string
  description: string
  requirements: string[]
  responsibilities: string[]
  salaryMin: string
  salaryMax: string
  currency: string
  salaryPeriod: string
  jobType: string
  remote: boolean
  sourceUrl: string
}

const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "CAD", "AUD"]
const PERIODS = { year: "per year", month: "per month", day: "per day", hour: "per hour" }
const JOB_TYPES = ["full-time", "part-time", "contract", "internship"]

export function ManualJobForm({ onSubmit, isLoading }: ManualJobFormProps) {
  const [jobUrl, setJobUrl] = useState("")
  const [isFetchingUrl, setIsFetchingUrl] = useState(false)
  const [form, setForm] = useState<ManualJobFormData>({
    title: "",
    company: "",
    location: "",
    description: "",
    requirements: [""],
    responsibilities: [""],
    salaryMin: "",
    salaryMax: "",
    currency: "EUR",
    salaryPeriod: "year",
    jobType: "full-time",
    remote: false,
    sourceUrl: "",
  })

  function updateField<K extends keyof ManualJobFormData>(key: K, value: ManualJobFormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function addListItem(key: "requirements" | "responsibilities") {
    setForm((prev) => ({ ...prev, [key]: [...prev[key], ""] }))
  }

  function removeListItem(key: "requirements" | "responsibilities", index: number) {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, i) => i !== index),
    }))
  }

  function updateListItem(key: "requirements" | "responsibilities", index: number, value: string) {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].map((item, i) => (i === index ? value : item)),
    }))
  }

  function parseFromDescription() {
    const lines = form.description
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0)

    const reqKeywords = ["require", "must have", "experience with", "proficient", "knowledge of", "minimum"]
    const respKeywords = ["responsible for", "will be", "you will", "duties", "role involves"]

    const reqs: string[] = []
    const resps: string[] = []

    for (const line of lines) {
      const lower = line.toLowerCase()
      if (reqKeywords.some((k) => lower.includes(k))) {
        reqs.push(line.replace(/^[-•*]\s*/, ""))
      } else if (respKeywords.some((k) => lower.includes(k))) {
        resps.push(line.replace(/^[-•*]\s*/, ""))
      }
    }

    if (reqs.length > 0 || resps.length > 0) {
      setForm((prev) => ({
        ...prev,
        requirements: reqs.length > 0 ? reqs : prev.requirements,
        responsibilities: resps.length > 0 ? resps : prev.responsibilities,
      }))
    }
  }

  async function handleFetchFromUrl() {
    if (!jobUrl.trim()) return
    setIsFetchingUrl(true)
    try {
      const res = await fetch("/api/jobs/from-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: jobUrl.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch job details from that URL")
      }
      setForm((prev) => ({
        ...prev,
        title: data.title || prev.title,
        company: data.company || prev.company,
        location: data.location || prev.location,
        description: data.description || prev.description,
        requirements: data.requirements?.length ? data.requirements : prev.requirements,
        responsibilities: data.responsibilities?.length ? data.responsibilities : prev.responsibilities,
        salaryMin: data.salaryMin != null ? String(data.salaryMin) : prev.salaryMin,
        salaryMax: data.salaryMax != null ? String(data.salaryMax) : prev.salaryMax,
        currency: data.currency || prev.currency,
        salaryPeriod: data.salaryPeriod || prev.salaryPeriod,
        jobType: JOB_TYPES.includes(data.jobType) ? data.jobType : prev.jobType,
        remote: typeof data.remote === "boolean" ? data.remote : prev.remote,
        sourceUrl: data.sourceUrl || jobUrl.trim(),
      }))
      if (data.usedAi === false) {
        toast.warning(
          "Couldn't use AI to structure this page, so a cruder fallback filled the fields in — double-check everything before saving.",
          { duration: 8000 }
        )
      } else {
        toast.success("Job details filled in — review and edit before saving")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to fetch job details from that URL")
    } finally {
      setIsFetchingUrl(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onSubmit({
      ...form,
      requirements: form.requirements.filter((r) => r.trim()),
      responsibilities: form.responsibilities.filter((r) => r.trim()),
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5 rounded-lg border p-3 bg-muted/30">
        <Label>Add from a link</Label>
        <div className="flex gap-2">
          <Input
            value={jobUrl}
            onChange={(e) => setJobUrl(e.target.value)}
            placeholder="https://company.com/careers/job-posting"
            type="url"
          />
          <Button
            type="button"
            variant="secondary"
            onClick={handleFetchFromUrl}
            disabled={isFetchingUrl || !jobUrl.trim()}
          >
            {isFetchingUrl ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
            Fetch
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Paste a link to the job posting and the fields below will be filled in for you to review — nothing is saved automatically.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>Job Title *</Label>
          <Input
            value={form.title}
            onChange={(e) => updateField("title", e.target.value)}
            placeholder="Software Engineer"
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Company *</Label>
          <Input
            value={form.company}
            onChange={(e) => updateField("company", e.target.value)}
            placeholder="Acme Corp"
            required
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>Location</Label>
          <Input
            value={form.location}
            onChange={(e) => updateField("location", e.target.value)}
            placeholder="San Francisco, CA"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Job Type</Label>
          <Select value={form.jobType} onValueChange={(v) => v && updateField("jobType", v)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {JOB_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <Label>Remote</Label>
        <Switch checked={form.remote} onCheckedChange={(v) => updateField("remote", v)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>Salary Min</Label>
          <Input
            type="number"
            value={form.salaryMin}
            onChange={(e) => updateField("salaryMin", e.target.value)}
            placeholder="50000"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Salary Max</Label>
          <Input
            type="number"
            value={form.salaryMax}
            onChange={(e) => updateField("salaryMax", e.target.value)}
            placeholder="100000"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>Currency</Label>
          <Select value={form.currency} onValueChange={(v) => v && updateField("currency", v)}>
            <SelectTrigger className="w-full" aria-label="Currency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([...CURRENCIES, form.currency])].map((code) => (
                <SelectItem key={code} value={code}>
                  {code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Paid</Label>
          <Select items={PERIODS} value={form.salaryPeriod} onValueChange={(v) => v && updateField("salaryPeriod", v)}>
            <SelectTrigger className="w-full" aria-label="Paid">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PERIODS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Source URL</Label>
        <Input
          value={form.sourceUrl}
          onChange={(e) => updateField("sourceUrl", e.target.value)}
          placeholder="https://..."
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label>Description *</Label>
          <Button type="button" variant="ghost" size="sm" onClick={parseFromDescription}>
            Parse from Description
          </Button>
        </div>
        <Textarea
          value={form.description}
          onChange={(e) => updateField("description", e.target.value)}
          placeholder="Paste the full job description here..."
          rows={6}
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label>Requirements</Label>
          <Button type="button" variant="ghost" size="sm" onClick={() => addListItem("requirements")}>
            <Plus className="size-3" />
            Add
          </Button>
        </div>
        {form.requirements.map((req, i) => (
          <div key={i} className="flex gap-2">
            <Input
              value={req}
              onChange={(e) => updateListItem("requirements", i, e.target.value)}
              placeholder={`Requirement ${i + 1}`}
            />
            {form.requirements.length > 1 && (
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => removeListItem("requirements", i)}>
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label>Responsibilities</Label>
          <Button type="button" variant="ghost" size="sm" onClick={() => addListItem("responsibilities")}>
            <Plus className="size-3" />
            Add
          </Button>
        </div>
        {form.responsibilities.map((resp, i) => (
          <div key={i} className="flex gap-2">
            <Input
              value={resp}
              onChange={(e) => updateListItem("responsibilities", i, e.target.value)}
              placeholder={`Responsibility ${i + 1}`}
            />
            {form.responsibilities.length > 1 && (
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => removeListItem("responsibilities", i)}>
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </div>
        ))}
      </div>

      <Button type="submit" disabled={isLoading || !form.title || !form.company || !form.description}>
        {isLoading ? <Loader2 className="size-4 animate-spin" /> : null}
        Save Job
      </Button>
    </form>
  )
}
