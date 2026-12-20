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
import TemplateSelector from "./TemplateSelector";
import CvEditor from "./CvEditor";
import CvPreview from "./CvPreview";
import AiCustomizer from "./AiCustomizer";
import { DEFAULT_CV_RULES } from "@/lib/services/latex/rules"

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
  // True when the LaTeX was edited after the last compile — downloading must
  // recompile first, otherwise you'd get the old PDF.
  const [pdfStale, setPdfStale] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState("");
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [report, setReport] = useState<GenerationReport | null>(null);
  const [cvId, setCvId] = useState<string | null>(null);
  const [cvRules, setCvRules] = useState<string[]>(DEFAULT_CV_RULES);
  const [ruleInput, setRuleInput] = useState("");

  useEffect(() => {
    async function fetchRules() {
      try {
        const res = await fetch("/api/settings");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.cvRules) && data.cvRules.length > 0) {
            setCvRules(data.cvRules);
          }
        }
      } catch {
        // Keep the defaults if this fails — not worth blocking the page over
      }
    }
    fetchRules();
  }, []);

  function addRule(value: string) {
    if (!value.trim()) return;
    setCvRules((prev) => [...prev, value.trim()]);
    setRuleInput("");
  }

  function removeRule(index: number) {
    setCvRules((prev) => prev.filter((_, i) => i !== index));
  }

  function resetRules() {
    setCvRules([...DEFAULT_CV_RULES]);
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

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplateId(templateId);
  };

  const handleProceedToGenerate = async () => {
    if (!selectedTemplateId || !selectedJobId) return;
    setCurrentStep(2);
    setIsGenerating(true);
    setGenerationError(null);
    setGenerationProgress("Reading the job and writing the text. This can take a minute or two with a local model.");

    try {
      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: selectedTemplateId, jobId: selectedJobId, rules: cvRules }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Generation failed");
      }
      const data = await res.json();

      setLatexCode(data.latex);
      setPdfUrl(data.pdfUrl ?? null);
      setCvId(data.cvVersionId);
      setPdfStale(false);
      setReport(readReport(data));
      setCurrentStep(3);
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : "Something went wrong.");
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
          rules: cvRules,
          versionId: cvId,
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
      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplateId,
          jobId: selectedJobId,
          versionId: cvId,
          rules: cvRules,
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
      const res = await fetch("/api/cv/versions", {
        method: cvId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cvId,
          latexCode,
          templateId: selectedTemplateId,
          rules: cvRules,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Save failed");
      }
      const data = await res.json();
      setCvId(data.id);
      setPdfUrl(data.pdfUrl ?? null);
      setPdfStale(false);
      // Saving can make the text smaller to fit on one page.
      if (data.latexCode) setLatexCode(data.latexCode);
      if (data.notice) toast.warning(data.notice, { duration: 8000 });
      onSaved?.(data.id);
      toast.success("CV saved and PDF compiled");
      return data.pdfUrl as string;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
      return null;
    }
  };

  const handleDownload = async () => {
    let url = pdfStale ? null : pdfUrl;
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
          <Card>
            <CardHeader>
              <CardTitle className="text-base">CV Rules</CardTitle>
              <CardDescription>
                These are sent as instructions to the AI on every generation — adjust them here for
                just this CV, or manage the defaults in Settings.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RuleListEditor
                label=""
                rules={cvRules}
                input={ruleInput}
                onInputChange={setRuleInput}
                onAdd={addRule}
                onRemove={removeRule}
                onReset={resetRules}
                placeholder="e.g., Maximum 2 pages for senior roles"
              />
            </CardContent>
          </Card>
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

      {currentStep === 2 && generationError && (
        <GenerationFailed
          label="CV"
          message={generationError}
          onRetry={handleProceedToGenerate}
          onBack={() => setCurrentStep(1)}
        />
      )}

      {currentStep === 2 && !generationError && (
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
        <div className="space-y-4">
          <GenerationNotice label="CV" report={report} onRetry={handleRegenerate} isGenerating={isGenerating} />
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
