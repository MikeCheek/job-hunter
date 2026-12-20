"use client"

import { useRef, useState } from "react"
import { toast } from "@/lib/toast"
import { Upload, FileText, Loader2, CheckCircle2, AlertCircle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import type { ExtractedProfile } from "@/lib/ai/schemas/extracted-profile"

interface ImportCvProps {
  // Saves the data; returns what couldn't be saved.
  onImport: (data: ExtractedProfile) => Promise<string[]>
}

export function ImportCv({ onImport }: ImportCvProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ success: boolean; message: string; notes?: string[] } | null>(null)

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setLoading(true)
    setResult(null)

    try {
      const formData = new FormData()
      formData.append("file", file)

      const res = await fetch("/api/profile/import", {
        method: "POST",
        body: formData,
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || "Import failed")
      }

      const data: ExtractedProfile & { removed?: string[] } = await res.json()

      const stats = [
        data.skills.length > 0 && `${data.skills.length} skills`,
        data.experiences.length > 0 && `${data.experiences.length} experiences`,
        data.education.length > 0 && `${data.education.length} education entries`,
        data.projects.length > 0 && `${data.projects.length} projects`,
        data.certifications.length > 0 && `${data.certifications.length} certifications`,
      ].filter(Boolean)

      const failed = await onImport(data)
      const notes = [
        ...failed.map((item) => `Couldn't save, please add it by hand: ${item}`),
        ...(data.removed ?? []).map((item) => `Left out, because it isn't in your CV: ${item}`),
      ]
      setResult({ success: true, message: `Imported: ${stats.join(", ") || "basic info"}`, notes })
      if (failed.length > 0) toast.warning("CV imported, but some items couldn't be saved")
      else toast.success("CV imported — check the details before using them")
    } catch (err) {
      setResult({
        success: false,
        message: (err instanceof Error && err.message) || "Failed to import CV",
      })
      toast.error("Failed to import CV")
    } finally {
      setLoading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="size-5" />
          Import from CV
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Upload className="mr-2 size-4" />
            )}
            {loading ? "Analyzing CV..." : "Upload CV"}
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.tex,.latex"
            className="hidden"
            onChange={handleFileChange}
          />

          <p className="text-sm text-muted-foreground">
            Upload a PDF or LaTeX (.tex) file to auto-fill your profile.
          </p>
        </div>

        {result && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-md border p-3 text-sm ${
              result.success
                ? "border-green-500/30 bg-green-500/10 text-green-400"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {result.success ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            )}
            <div className="min-w-0 space-y-1">
              <p>{result.message}</p>
              {result.notes && result.notes.length > 0 && (
                <ul className="list-disc space-y-1 break-words pl-4 text-foreground">
                  {result.notes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
