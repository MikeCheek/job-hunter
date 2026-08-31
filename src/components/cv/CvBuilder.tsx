"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, FileText, Sparkles, Download, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { JobCombobox } from "@/components/jobs/JobCombobox";
import { cn } from "@/lib/utils";
import TemplateSelector from "./TemplateSelector";
import CvEditor from "./CvEditor";
import CvPreview from "./CvPreview";
import AiCustomizer from "./AiCustomizer";

interface CvBuilderProps {
  onSaved?: (id: string) => void;
}

interface SavedJob {
  id: string;
  title: string;
  company: string;
  starred?: boolean;
}

const steps = [
  { id: 1, label: "Template", icon: FileText },
  { id: 2, label: "AI Generate", icon: Sparkles },
  { id: 3, label: "Edit & Preview", icon: FileText },
  { id: 4, label: "Download", icon: Download },
];

export default function CvBuilder({ onSaved }: CvBuilderProps) {
  const searchParams = useSearchParams();
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [jobs, setJobs] = useState<SavedJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>(searchParams.get("jobId") || "");
  const [latexCode, setLatexCode] = useState("");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState("");
  const [changes, setChanges] = useState<{ field: string; before: string; after: string }[]>([]);
  const [cvId, setCvId] = useState<string | null>(null);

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

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplateId(templateId);
  };

  const handleProceedToGenerate = async () => {
    if (!selectedTemplateId || !selectedJobId) return;
    setCurrentStep(2);
    setIsGenerating(true);
    setGenerationProgress("Initializing AI...");

    try {
      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: selectedTemplateId, jobId: selectedJobId }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Generation failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl);
      setCvId(data.cvVersionId);
      setChanges(data.changes || []);
      setCurrentStep(3);
    } catch (err) {
      setGenerationProgress(err instanceof Error ? err.message : "Error occurred. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCustomize = async (jobId: string, focusAreas: string[]) => {
    setIsGenerating(true);
    setGenerationProgress("Customizing for job...");

    try {
      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplateId,
          jobId,
          focusAreas,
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
      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplateId,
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

  const [isCompiling, setIsCompiling] = useState(false);

  const handleSave = async () => {
    try {
      const res = await fetch("/api/cv/versions", {
        method: cvId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cvId,
          latexCode,
          templateId: selectedTemplateId,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Save failed");
      }
      const data = await res.json();
      setCvId(data.id);
      setPdfUrl(data.pdfUrl);
      onSaved?.(data.id);
      toast.success("CV saved and PDF compiled");
      return data.pdfUrl as string;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
      return null;
    }
  };

  const handleDownload = async () => {
    let url = pdfUrl;
    if (!url) {
      // No compiled PDF yet — compile (and save) on the way to
      // downloading, rather than requiring a separate Save click first.
      setIsCompiling(true);
      url = await handleSave();
      setIsCompiling(false);
      if (!url) return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = `cv-${cvId || "draft"}.pdf`;
    link.click();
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
                Your CV is generated by AI to match a specific job posting — pick which one.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label>Job</Label>
                <JobCombobox jobs={jobs} value={selectedJobId} onChange={setSelectedJobId} />
                {jobs.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No saved jobs yet — add one from the Jobs page first.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
          <TemplateSelector
            selectedTemplateId={selectedTemplateId}
            onSelect={handleTemplateSelect}
          />
          <div className="flex justify-end">
            <Button
              onClick={handleProceedToGenerate}
              disabled={!selectedTemplateId || !selectedJobId}
            >
              Generate CV with AI
              <Sparkles className="h-4 w-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {currentStep === 2 && (
        <Card>
          <CardContent className="py-12">
            <div className="text-center space-y-4">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto" />
              <p className="text-lg font-medium">Generating your CV...</p>
              <p className="text-muted-foreground">{generationProgress}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {currentStep === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
              <div className="xl:col-span-3">
                <CvPreview
                  latexCode={latexCode}
                  pdfUrl={pdfUrl}
                  onDownload={handleDownload}
                  onCompile={handleSave}
                  isCompiling={isCompiling}
                />
              </div>
              <div className="xl:col-span-2">
                <CvEditor
                  latexCode={latexCode}
                  onChange={setLatexCode}
                  onRegenerate={handleRegenerate}
                  isRegenerating={isGenerating}
                />
              </div>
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
              <Button variant="outline" onClick={handleDownload} disabled={isCompiling}>
                {isCompiling ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-1" />
                )}
                {isCompiling ? "Compiling..." : "Download"}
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
