"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, FileText, Sparkles, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import CoverLetterEditor from "./CoverLetterEditor";
import CoverLetterPreview from "./CoverLetterPreview";
import AiCustomizer from "./AiCustomizer";
import TemplateSelector from "./TemplateSelector";

interface CoverLetterBuilderProps {
  onSaved?: (id: string) => void;
}

interface SavedJob {
  id: string;
  title: string;
  company: string;
}

const steps = [
  { id: 1, label: "Select", icon: FileText },
  { id: 2, label: "AI Generate", icon: Sparkles },
  { id: 3, label: "Edit & Preview", icon: FileText },
  { id: 4, label: "Download", icon: Download },
];

export default function CoverLetterBuilder({ onSaved }: CoverLetterBuilderProps) {
  const searchParams = useSearchParams();
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [jobs, setJobs] = useState<SavedJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>(searchParams.get("jobId") || "");
  const [latexCode, setLatexCode] = useState("");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState("");
  const [changes, setChanges] = useState<{ field: string; before: string; after: string }[]>([]);
  const [clId, setClId] = useState<string | null>(null);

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

  const handleGenerate = async () => {
    if (!selectedTemplate || !selectedJobId) return;
    setCurrentStep(2);
    setIsGenerating(true);
    setGenerationProgress("Initializing AI...");

    try {
      const res = await fetch("/api/cover-letter/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplate,
          jobId: selectedJobId,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Generation failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl);
      setClId(data.coverLetterVersionId);
      setChanges(data.changes || []);
      setCurrentStep(3);
    } catch (err) {
      setGenerationProgress(err instanceof Error ? err.message : "Error occurred. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCustomize = async (jobId: string, tone: string) => {
    setIsGenerating(true);
    setGenerationProgress("Customizing for job...");

    try {
      const res = await fetch("/api/cover-letter/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplate,
          jobId,
          tone,
          existingLatex: latexCode,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Customization failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl);
      setChanges(data.changes || []);
    } catch (err) {
      setGenerationProgress(err instanceof Error ? err.message : "Error occurred. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    setIsGenerating(true);
    setGenerationProgress("Regenerating...");

    try {
      const res = await fetch("/api/cover-letter/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplate,
          jobId: selectedJobId,
          existingLatex: latexCode,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Regeneration failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl);
      setChanges(data.changes || []);
    } catch (err) {
      setGenerationProgress(err instanceof Error ? err.message : "Error occurred. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSave = async () => {
    try {
      const res = await fetch("/api/cover-letter/versions", {
        method: clId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: clId,
          latexCode,
          templateId: selectedTemplate,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Save failed");
      }
      const data = await res.json();
      setClId(data.id);
      onSaved?.(data.id);
      toast.success("Cover letter version saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    }
  };

  const handleDownload = () => {
    if (pdfUrl) {
      const link = document.createElement("a");
      link.href = pdfUrl;
      link.download = `cover-letter-${clId || "draft"}.pdf`;
      link.click();
    }
  };

  return (
    <div className="space-y-6">
      <StepIndicator currentStep={currentStep} steps={steps} />

      {currentStep === 1 && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Target Job</CardTitle>
              <CardDescription>
                Your cover letter is generated by AI to match a specific job posting — pick which one.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label>Job</Label>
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
                {jobs.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No saved jobs yet — add one from the Jobs page first.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
          <TemplateSelector selectedTemplateId={selectedTemplate} onSelect={setSelectedTemplate} />
          <div className="flex justify-end">
            <Button
              onClick={handleGenerate}
              size="lg"
              disabled={!selectedTemplate || !selectedJobId}
            >
              <Sparkles className="h-5 w-5 mr-2" />
              Generate Cover Letter with AI
            </Button>
          </div>
        </div>
      )}

      {currentStep === 2 && (
        <Card>
          <CardContent className="py-12">
            <div className="text-center space-y-4">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto" />
              <p className="text-lg font-medium">Generating your cover letter...</p>
              <p className="text-muted-foreground">{generationProgress}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {currentStep === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <CoverLetterEditor
                latexCode={latexCode}
                onChange={setLatexCode}
                onRegenerate={handleRegenerate}
                isRegenerating={isGenerating}
              />
              <CoverLetterPreview
                latexCode={latexCode}
                pdfUrl={pdfUrl}
                onDownload={handleDownload}
              />
            </div>
          </div>
          <div className="space-y-4">
            <AiCustomizer
              onCustomize={handleCustomize}
              isGenerating={isGenerating}
              generationProgress={generationProgress}
              changes={changes}
              initialJobId={selectedJobId}
            />
            <div className="flex gap-2">
              <Button className="flex-1" onClick={handleSave}>
                Save Version
              </Button>
              <Button variant="outline" onClick={handleDownload} disabled={!pdfUrl}>
                <Download className="h-4 w-4 mr-1" />
                Download
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StepIndicator({
  currentStep,
  steps,
}: {
  currentStep: number;
  steps: { id: number; label: string; icon: typeof FileText }[];
}) {
  return (
    <div className="flex items-center justify-center gap-2">
      {steps.map((step, index) => {
        const isActive = currentStep === step.id;
        const isCompleted = currentStep > step.id;
        const Icon = step.icon;

        return (
          <div key={step.id} className="flex items-center">
            <div
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-full text-sm font-medium transition-colors",
                isActive && "bg-primary text-primary-foreground",
                isCompleted && "bg-primary/20 text-primary",
                !isActive && !isCompleted && "bg-muted text-muted-foreground"
              )}
            >
              {isCompleted ? (
                <Check className="h-4 w-4" />
              ) : (
                <Icon className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">{step.label}</span>
            </div>
            {index < steps.length - 1 && (
              <div
                className={cn(
                  "w-8 h-0.5 mx-1",
                  currentStep > step.id ? "bg-primary" : "bg-muted"
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
