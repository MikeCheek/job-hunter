"use client"

import { useState } from "react"
import { Link2, Loader2, CheckCircle2, XCircle, Sparkles } from "lucide-react"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog"

interface AddJobSourceDialogProps {
  onAdded?: () => void
}

type TestState = { status: "idle" } | { status: "testing" } | { status: "pass" } | { status: "fail"; reason: string }

export function AddJobSourceDialog({ onAdded }: AddJobSourceDialogProps) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState("")
  const [name, setName] = useState("")
  const [searchUrlTemplate, setSearchUrlTemplate] = useState("")
  const [testState, setTestState] = useState<TestState>({ status: "idle" })
  const [isSaving, setIsSaving] = useState(false)

  function resetAndClose() {
    setOpen(false)
    setUrl("")
    setName("")
    setSearchUrlTemplate("")
    setTestState({ status: "idle" })
  }

  // Any edit to the URL invalidates a previous test result — the user
  // shouldn't be able to add based on a test result for a different URL.
  function handleUrlChange(value: string) {
    setUrl(value)
    setTestState({ status: "idle" })
  }

  async function handleTest() {
    if (!url.trim()) return
    setTestState({ status: "testing" })
    try {
      const res = await fetch("/api/job-sources/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      })
      const data = await res.json()
      if (res.ok && data.ok) {
        setTestState({ status: "pass" })
      } else {
        setTestState({ status: "fail", reason: data.reason || data.error || "This URL couldn't be verified" })
      }
    } catch (err) {
      setTestState({ status: "fail", reason: err instanceof Error ? err.message : "Test failed" })
    }
  }

  async function handleAdd() {
    if (searchUrlTemplate.trim() && !searchUrlTemplate.includes("{keywords}")) {
      toast.error('Search URL template must include "{keywords}"')
      return
    }
    setIsSaving(true)
    try {
      const res = await fetch("/api/job-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          name: name.trim() || undefined,
          searchUrlTemplate: searchUrlTemplate.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to add job source")

      toast.success(
        `Added — found ${data.jobsSaved} job${data.jobsSaved === 1 ? "" : "s"}. These are hidden from the main Jobs list by default — select "Company Sources" there to see them.`
      )
      if (data.notes?.length > 0) {
        toast.info(data.notes[0])
      }
      onAdded?.()
      resetAndClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add job source")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : resetAndClose())}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Link2 className="size-4" />
        Add Job Source
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Job Listing Source</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Add a company&apos;s careers page (or any page listing multiple job openings). It&apos;s
            tested for reachability first — once confirmed, AI reads the page, identifies each
            listing and its own link, and saves them for full detail extraction later.
          </p>
          <div className="space-y-2">
            <Label htmlFor="source-url">URL</Label>
            <Input
              id="source-url"
              value={url}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://company.com/careers"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="source-name">Name (optional)</Label>
            <Input
              id="source-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme Corp"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="source-template">Search URL template (optional)</Label>
            <Input
              id="source-template"
              value={searchUrlTemplate}
              onChange={(e) => setSearchUrlTemplate(e.target.value)}
              placeholder="https://company.com/jobs?q={keywords}"
            />
            <p className="text-xs text-muted-foreground">
              If this site&apos;s job search accepts a query in its URL, add it here with{" "}
              <code className="font-mono">{"{keywords}"}</code> where the search terms go (and
              optionally <code className="font-mono">{"{location}"}</code>). This source can then
              be searched like LinkedIn/Indeed — select &quot;My Job Sources&quot; when searching.
              Leave blank to just periodically re-check the URL above instead.
            </p>
          </div>

          {testState.status === "pass" && (
            <div className="flex items-center gap-2 rounded-lg border border-green-500/30 bg-green-500/5 px-3 py-2 text-sm text-green-700 dark:text-green-500">
              <CheckCircle2 className="size-4 shrink-0" />
              Page is reachable and looks like it has real content.
            </div>
          )}
          {testState.status === "fail" && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              <XCircle className="size-4 shrink-0 mt-0.5" />
              <span>{testState.reason}</span>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={resetAndClose}>
            Cancel
          </Button>
          {testState.status === "pass" ? (
            <Button onClick={handleAdd} disabled={isSaving}>
              {isSaving ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {isSaving ? "Extracting listings..." : "Add & Extract Listings"}
            </Button>
          ) : (
            <Button onClick={handleTest} disabled={!url.trim() || testState.status === "testing"}>
              {testState.status === "testing" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Link2 className="size-4" />
              )}
              {testState.status === "testing" ? "Testing..." : "Test URL"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
