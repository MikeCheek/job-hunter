"use client"

import { Suspense, useState, type FormEvent } from "react"
import { useSearchParams } from "next/navigation"
import { Loader2, Lock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

function LoginForm() {
  const searchParams = useSearchParams()
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || "Login failed")
      }
      // Only follow same-app relative paths, never an absolute URL.
      const next = searchParams.get("next")
      const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/"
      // What the Save button sends is after the "#".
      window.location.href = target + window.location.hash
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed")
      setSubmitting(false)
    }
  }

  return (
    // Covers the app shell (sidebar/header) rendered by the root layout.
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6">
        <div className="flex items-center gap-2">
          <Lock className="size-5 text-muted-foreground" />
          <h1 className="text-lg font-semibold">JobFinder</h1>
        </div>
        <Input
          type="password"
          name="password"
          autoComplete="current-password"
          aria-label="Password"
          autoFocus
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={submitting || !password}>
          {submitting ? <Loader2 className="size-4 animate-spin" /> : "Sign in"}
        </Button>
      </form>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
