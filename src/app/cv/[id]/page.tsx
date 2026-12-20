"use client";

import { useState, useEffect, use } from "react";
import { ArrowLeft, Save, Download } from "lucide-react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import CvEditor from "@/components/cv/CvEditor";
import CvPreview from "@/components/cv/CvPreview";

interface CvData {
  id: string;
  name: string;
  latexCode: string;
  pdfUrl?: string;
  templateId: string;
}

export default function CvEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [cv, setCv] = useState<CvData | null>(null);
  const [latexCode, setLatexCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchCv() {
      try {
        const res = await fetch(`/api/cv/${id}`);
        if (!res.ok) throw new Error("Failed to fetch CV");
        const data = await res.json();
        setCv(data);
        setLatexCode(data.latexCode);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load CV");
      } finally {
        setLoading(false);
      }
    }
    fetchCv();
  }, [id]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/cv/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ latexCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save");
      if (data.latexCode) setLatexCode(data.latexCode);
      if (data.notice) toast.warning(data.notice, { duration: 8000 });
      else toast.success("Saved");
      setCv((prev) => (prev ? { ...prev, ...data } : null));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = () => {
    if (cv?.pdfUrl) {
      window.open(`/api/cv/${id}/download`, "_blank");
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="space-y-4">
          <div className="h-8 bg-muted rounded w-48 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="h-96 bg-muted rounded animate-pulse" />
            <div className="h-96 bg-muted rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !cv) {
    return (
      <div className="container mx-auto py-8 px-4">
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-destructive">{error || "CV not found"}</p>
            <Link href="/cv">
              <Button variant="outline" className="mt-4">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to CV Builder
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/cv">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold">{cv.name}</h1>
            <p className="text-sm text-muted-foreground">Edit CV</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleDownload} disabled={!cv.pdfUrl}>
            <Download className="h-4 w-4 mr-1" />
            Download PDF
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-1" />
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CvEditor
          latexCode={latexCode}
          onChange={setLatexCode}
        />
        <CvPreview
          latexCode={latexCode}
          pdfUrl={cv.pdfUrl || null}
          onDownload={handleDownload}
        />
      </div>
    </div>
  );
}
