"use client";

import { useState, useEffect } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

interface SavedJob {
  id: string;
  title: string;
  company: string;
}

interface AiCustomizerProps {
  onCustomize: (jobId: string, tone: string) => void;
  initialJobId?: string;
  isGenerating?: boolean;
  generationProgress?: string;
  changes?: { field: string; before: string; after: string }[];
}

const toneOptions = [
  { id: "professional", label: "Professional" },
  { id: "enthusiastic", label: "Enthusiastic" },
  { id: "confident", label: "Confident" },
  { id: "concise", label: "Concise" },
];

export default function AiCustomizer({
  onCustomize,
  initialJobId,
  isGenerating = false,
  generationProgress,
  changes,
}: AiCustomizerProps) {
  const [jobs, setJobs] = useState<SavedJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>(initialJobId || "");
  const [selectedTone, setSelectedTone] = useState("professional");

  useEffect(() => {
    async function fetchJobs() {
      try {
        const res = await fetch("/api/jobs");
        if (!res.ok) throw new Error("Failed to fetch jobs");
        const data = await res.json();
        setJobs(data);
      } catch {
        // Jobs not available yet
      }
    }
    fetchJobs();
  }, []);

  const handleCustomize = () => {
    if (!selectedJobId) return;
    onCustomize(selectedJobId, selectedTone);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            Customize for this Job
          </CardTitle>
          <CardDescription>
            AI will tailor your cover letter to match the selected job posting
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Target Job</Label>
            <Select value={selectedJobId} onValueChange={(v) => v && setSelectedJobId(v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select a saved job">
                  {(id: string) => {
                    const job = jobs.find((j) => j.id === id)
                    return job ? `${job.title} at ${job.company}` : "Select a saved job"
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {jobs.map((job) => (
                  <SelectItem key={job.id} value={job.id}>
                    {job.title} at {job.company}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label>Tone</Label>
            <Select value={selectedTone} onValueChange={(v) => v && setSelectedTone(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {toneOptions.map((tone) => (
                  <SelectItem key={tone.id} value={tone.id}>
                    {tone.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            className="w-full"
            onClick={handleCustomize}
            disabled={!selectedJobId || isGenerating}
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {generationProgress || "Generating..."}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 mr-2" />
                Customize
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {changes && changes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Changes Made</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {changes.map((change, i) => (
                <div key={i} className="border rounded-md p-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                    <div className="bg-destructive/10 p-2 rounded">
                      <span className="text-xs font-medium text-destructive">Before:</span>
                      <p className="mt-1">{change.before}</p>
                    </div>
                    <div className="bg-green-500/10 p-2 rounded">
                      <span className="text-xs font-medium text-green-600">After:</span>
                      <p className="mt-1">{change.after}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
