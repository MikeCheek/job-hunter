"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import { Check, FileText, Sparkles, Download, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { JobCombobox } from "@/components/jobs/JobCombobox";
import { GenerationFailed, GenerationNotice, readReport, type GenerationReport } from "@/components/shared/GenerationStatus";
import { RuleListEditor } from "@/components/shared/RuleListEditor";
import { cn } from "@/lib/utils";
import CoverLetterEditor from "./CoverLetterEditor";
import CoverLetterPreview from "./CoverLetterPreview";
import AiCustomizer from "./AiCustomizer";
import TemplateSelector from "./TemplateSelector";
import { DEFAULT_COVER_LETTER_RULES } from "@/lib/services/latex/rules"

interface CoverLetterBuilderProps {
  onSaved?: (id: string) => void;
}

interface SavedJob {
  id: string;
  title: string;
  company: string;
  starred?: boolean;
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
  // True when the LaTeX was edited after the last compile — downloading must
  // recompile first, otherwise you'd get the old PDF.
  const [pdfStale, setPdfStale] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState("");
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [report, setReport] = useState<GenerationReport | null>(null);
  const [clId, setClId] = useState<string | null>(null);
  const [coverLetterRules, setCoverLetterRules] = useState<string[]>(DEFAULT_COVER_LETTER_RULES);
  const [ruleInput, setRuleInput] = useState("");

  useEffect(() => {
    async function fetchRules() {
      try {
        const res = await fetch("/api/settings");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.coverLetterRules) && data.coverLetterRules.length > 0) {
            setCoverLetterRules(data.coverLetterRules);
          }
        }
      } catch {
        // Keep the defaults if this fails
      }
    }
    fetchRules();
  }, []);

  function addRule(value: string) {
    if (!value.trim()) return;
    setCoverLetterRules((prev) => [...prev, value.trim()]);
    setRuleInput("");
  }

  function removeRule(index: number) {
    setCoverLetterRules((prev) => prev.filter((_, i) => i !== index));
  }

  function resetRules() {
    setCoverLetterRules([...DEFAULT_COVER_LETTER_RULES]);
  }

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
    setGenerationError(null);
    setGenerationProgress("Reading the job and writing the text. This can take a minute or two with a local model.");

    try {
      const res = await fetch("/api/cover-letter/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplate,
          jobId: selectedJobId,
          rules: coverLetterRules,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Generation failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl ?? null);
      setClId(data.coverLetterVersionId);
      setPdfStale(false);
      setReport(readReport(data));
      setCurrentStep(3);
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : "Something went wrong.");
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
          rules: coverLetterRules,
          versionId: clId,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Customization failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl ?? null);
      setPdfStale(false);
      setReport(readReport(data));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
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
          versionId: clId,
          rules: coverLetterRules,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Regeneration failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl ?? null);
      setPdfStale(false);
      setReport(readReport(data));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const [isCompiling, setIsCompiling] = useState(false);

  const handleSave = async () => {
    try {
      const res = await fetch("/api/cover-letter/versions", {
        method: clId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: clId,
          latexCode,
          templateId: selectedTemplate,
          rules: coverLetterRules,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Save failed");
      }
      const data = await res.json();
      setClId(data.id);
      setPdfUrl(data.pdfUrl ?? null);
      setPdfStale(false);
      // Saving can make the text smaller to fit on one page.
      if (data.latexCode) setLatexCode(data.latexCode);
      if (data.notice) toast.warning(data.notice, { duration: 8000 });
      onSaved?.(data.id);
      toast.success("Cover letter saved and PDF compiled");
      return data.pdfUrl as string;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
      return null;
    }
  };

  const handleDownload = async () => {
    let url = pdfStale ? null : pdfUrl;
    if (!url) {
      setIsCompiling(true);
      url = await handleSave();
      setIsCompiling(false);
      if (!url) return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = `cover-letter-${clId || "draft"}.pdf`;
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
                Your cover letter is generated by AI to match a specific job posting — pick which one.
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
          <TemplateSelector selectedTemplateId={selectedTemplate} onSelect={setSelectedTemplate} />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cover Letter Rules</CardTitle>
              <CardDescription>
                These are sent as instructions to the AI on every generation — adjust them here for
                just this cover letter, or manage the defaults in Settings.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RuleListEditor
                label=""
                rules={coverLetterRules}
                input={ruleInput}
                onInputChange={setRuleInput}
                onAdd={addRule}
                onRemove={removeRule}
                onReset={resetRules}
                placeholder="e.g., Keep the tone formal"
              />
            </CardContent>
          </Card>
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

      {currentStep === 2 && generationError && (
        <GenerationFailed
          label="cover letter"
          message={generationError}
          onRetry={handleGenerate}
          onBack={() => setCurrentStep(1)}
        />
      )}

      {currentStep === 2 && !generationError && (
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
        <div className="space-y-4">
          <GenerationNotice label="cover letter" report={report} onRetry={handleRegenerate} isGenerating={isGenerating} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                <div className="xl:col-span-3">
                  <CoverLetterPreview
                    latexCode={latexCode}
                    pdfUrl={pdfUrl}
                    onDownload={handleDownload}
                    onCompile={handleSave}
                    isCompiling={isCompiling}
                  />
                </div>
                <div className="xl:col-span-2">
                  <CoverLetterEditor
                    latexCode={latexCode}
                    onChange={(value: string) => {
                      setLatexCode(value);
                      setPdfStale(true);
                    }}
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
