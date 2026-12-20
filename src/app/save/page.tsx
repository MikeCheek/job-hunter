"use client"

import { PageContainer } from "@/components/layout/PageContainer"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { AlertTriangle, BookmarkPlus, Check, Copy, Loader2 } from "lucide-react"
import { toast } from "@/lib/toast"
import { readPayload, saveButtonCode, type SavePayload } from "@/lib/save-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface SavedJob {
  id: string
  title: string
  company: string
}

type View =
  | { step: "loading" }
  | { step: "install" }
  | { step: "confirm"; page: SavePayload }
  | { step: "saving" }
  | { step: "missing"; reason: string }
  | { step: "failed"; reason: string }
  | { step: "saved"; job: SavedJob; isNew: boolean }

type Score = { state: "working" } | { state: "done"; matchScore: number; recommendation: string } | { state: "failed"; reason: string }

export default function SavePage() {
  const [view, setView] = useState<View>({ step: "loading" })
  const [buttonKey, setButtonKey] = useState("")
  const [score, setScore] = useState<Score | null>(null)
  const [title, setTitle] = useState("")
  const [company, setCompany] = useState("")
  const payload = useRef<SavePayload | null>(null)
  const started = useRef(false)

  const scoreJob = useCallback(async (jobId: string) => {
    setScore({ state: "working" })
    try {
      const res = await fetch(`/api/jobs/${jobId}/analyze`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "The job couldn't be scored")
      setScore({ state: "done", matchScore: data.matchScore, recommendation: data.recommendation })
    } catch (err) {
      setScore({ state: "failed", reason: err instanceof Error ? err.message : "The job couldn't be scored" })
    }
  }, [])

  const save = useCallback(
    async (known: { title?: string; company?: string } = {}) => {
      const page = payload.current
      if (!page) return
      setView({ step: "saving" })
      try {
        const res = await fetch("/api/jobs/save-page", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: page.url, html: page.html, pageTitle: page.pageTitle, selection: page.selection, ...known }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.status === 422) {
          setTitle(data.title ?? "")
          setCompany(data.company ?? "")
          setView({ step: "missing", reason: data.reason })
          return
        }
        if (!res.ok) throw new Error(data.error || "The job couldn't be saved")
        setView({ step: "saved", job: data.job, isNew: data.isNew })
        if (data.isNew || !data.hasScore) await scoreJob(data.job.id)
      } catch (err) {
        setView({ step: "failed", reason: err instanceof Error ? err.message : "The job couldn't be saved" })
      }
    },
    [scoreJob]
  )

  useEffect(() => {
    if (started.current) return
    started.current = true
    const page = readPayload(window.location.hash)
    // The address holds a whole page: keep it out of the history.
    if (window.location.hash) window.history.replaceState(null, "", "/save")
    payload.current = page
    fetch("/api/jobs/save-page")
      .then((res) => (res.ok ? res.json() : { key: null }))
      .catch(() => ({ key: null }))
      .then(({ key }: { key: string | null }) => {
        setButtonKey(key ?? "")
        if (!page) setView({ step: "install" })
        else if (key && page.key === key) save()
        else setView({ step: "confirm", page })
      })
  }, [save])

  return (
    <PageContainer title="Save Button" className="max-w-2xl">
      {view.step === "loading" && <Working text="Opening…" />}
      {view.step === "saving" && <Working text="Reading the ad and saving it…" />}
      {view.step === "install" && <Install buttonKey={buttonKey} />}

      {view.step === "confirm" && (
        <Card>
          <CardHeader>
            <CardTitle>Save this page as a job?</CardTitle>
            <CardDescription className="break-words">
              {`${view.page.pageTitle || "Untitled page"} — ${hostOf(view.page.url)}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              You&apos;re asked because this wasn&apos;t sent by your current Save button. If you did press it, replace the old
              button with the one on <Link href="/save" className="underline" target="_blank">this page</Link>.
            </p>
            <Button onClick={() => save()}>Save job</Button>
          </CardContent>
        </Card>
      )}

      {view.step === "missing" && (
        <Card>
          <CardHeader>
            <CardTitle>Something is missing</CardTitle>
            <CardDescription>{view.reason}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                save({ title, company })
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="save-title">Job title</Label>
                <Input id="save-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="save-company">Company</Label>
                <Input id="save-company" value={company} onChange={(e) => setCompany(e.target.value)} required />
              </div>
              <Button type="submit" disabled={!title.trim() || !company.trim()}>Save job</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {view.step === "failed" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-destructive" /> Not saved
            </CardTitle>
            <CardDescription>{view.reason}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => save()}>Try again</Button>
          </CardContent>
        </Card>
      )}

      {view.step === "saved" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Check className="size-5 text-emerald-500" /> {view.isNew ? "Job saved" : "You already had this job"}
            </CardTitle>
            <CardDescription>
              {view.job.title} at {view.job.company}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div role="status" className="text-sm">
              {score?.state === "working" && (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Comparing it with your profile…
                </span>
              )}
              {score?.state === "done" && (
                <span>
                  <strong>{Math.round(score.matchScore)}% match</strong> — {score.recommendation}
                </span>
              )}
              {score?.state === "failed" && <span className="text-muted-foreground">No score yet: {score.reason}</span>}
            </div>
            <Button render={<Link href={`/jobs/${view.job.id}`} />} nativeButton={false}>
              Open the job
            </Button>
          </CardContent>
        </Card>
      )}
    </PageContainer>
  )
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ""
  }
}

function Working({ text }: { text: string }) {
  return (
    <div role="status" className="flex items-center gap-3 p-8 text-muted-foreground">
      <Loader2 className="size-5 animate-spin" /> {text}
    </div>
  )
}

function CopyButton({ code }: { code: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() =>
        navigator.clipboard.writeText(code).then(
          () => toast.success("Copied"),
          () => toast.error("The browser didn't allow copying")
        )
      }
    >
      <Copy className="size-3.5" /> Copy
    </Button>
  )
}

function Install({ buttonKey }: { buttonKey: string }) {
  const code = saveButtonCode(window.location.origin, buttonKey)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Save to JobFinder button</CardTitle>
        <CardDescription>
          Adds the job you&apos;re looking at, from Indeed, LinkedIn, Adzuna, a company&apos;s site or almost any other,
          also where you need to be signed in. It reads the page you have open, only when you press it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        <ol className="hidden list-decimal space-y-3 pl-5 pointer-coarse:block">
          <li>
            <CopyButton code={code} /> the button&apos;s code.
          </li>
          <li>Add a bookmark for any page, then edit it: name it “Save job” and paste the code as its address.</li>
          <li>
            Open a job&apos;s page in the browser, type “Save job” in the address bar and tap the bookmark it suggests. The job is
            saved and scored.
          </li>
        </ol>
        <ol className="list-decimal space-y-3 pl-5 pointer-coarse:hidden">
          <li>
            Show your browser&apos;s bookmarks bar: <kbd className="rounded border px-1">Ctrl</kbd> +{" "}
            <kbd className="rounded border px-1">Shift</kbd> + <kbd className="rounded border px-1">B</kbd>
          </li>
          <li>
            Drag this onto it:{" "}
            <a
              // React refuses to render an address that contains code.
              ref={(el) => el?.setAttribute("href", code)}
              onClick={(e) => {
                e.preventDefault()
                toast.info("Drag it onto the bookmarks bar, then press it on a job's page")
              }}
              draggable
              className="inline-flex cursor-grab items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground"
            >
              <BookmarkPlus className="size-4" />
              Save to JobFinder
            </a>
          </li>
          <li>On a job&apos;s page, press it. The job is saved and scored in a new tab.</li>
        </ol>
        <div className="space-y-2 text-muted-foreground">
          <p>
            If a page is read badly, select the text of the ad first and press the button again: only that text is used.
          </p>
          <p className="pointer-coarse:hidden">
            Can&apos;t drag it? Add a bookmark for any page, edit it, and paste this as its address: <CopyButton code={code} />
          </p>
          <p>The button opens JobFinder at the address you&apos;re using now, so add it separately on each device.</p>
        </div>
      </CardContent>
    </Card>
  )
}
