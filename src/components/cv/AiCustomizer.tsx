"use client";

import { useState, useEffect } from "react";
import { Sparkles, ChevronDown, CheckSquare, Square, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

interface SavedJob {
  id: string;
  title: string;
  company: string;
}

interface AiCustomizerProps {
  onCustomize: (jobId: string, focusAreas: string[]) => void;
  initialJobId?: string;
  isGenerating?: boolean;
  generationProgress?: string;
  changes?: { field: string; before: string; after: string }[];
}

const focusAreaOptions = [
  { id: "skills", label: "Skills" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "education", label: "Education" },
  { id: "summary", label: "Summary" },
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
  const [focusAreas, setFocusAreas] = useState<string[]>(["skills", "experience", "summary"]);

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

  const toggleFocusArea = (areaId: string) => {
    setFocusAreas((prev) =>
      prev.includes(areaId) ? prev.filter((a) => a !== areaId) : [...prev, areaId]
    );
  };

  const handleCustomize = () => {
    if (!selectedJobId) return;
    onCustomize(selectedJobId, focusAreas);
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
            AI will tailor your CV to match the selected job posting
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
            <Label>Focus Areas</Label>
            <div className="grid grid-cols-2 gap-2">
              {focusAreaOptions.map((area) => {
                const isSelected = focusAreas.includes(area.id);
                return (
                  <Button
                    key={area.id}
                    variant={isSelected ? "default" : "outline"}
                    size="sm"
                    className="justify-start"
                    onClick={() => toggleFocusArea(area.id)}
                  >
                    {isSelected ? (
                      <CheckSquare className="h-4 w-4 mr-2" />
                    ) : (
                      <Square className="h-4 w-4 mr-2" />
                    )}
                    {area.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <Button
            className="w-full"
            onClick={handleCustomize}
            disabled={!selectedJobId || isGenerating || focusAreas.length === 0}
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
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant="outline">{change.field}</Badge>
                  </div>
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
