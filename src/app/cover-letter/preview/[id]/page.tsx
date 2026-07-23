"use client";

import { useState, useEffect, use } from "react";
import { ArrowLeft, Download } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import PdfViewer from "@/components/shared/PdfViewer";

export default function CoverLetterPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCoverLetter() {
      try {
        const res = await fetch(`/api/cover-letter/${id}`);
        if (!res.ok) throw new Error("Failed to fetch cover letter");
        const data = await res.json();
        setPdfUrl(data.pdfUrl);
      } catch {
        // Handle error
      } finally {
        setLoading(false);
      }
    }
    fetchCoverLetter();
  }, [id]);

  const handleDownload = () => {
    window.open(`/api/cover-letter/${id}/download`, "_blank");
  };

  return (
    <div className="container mx-auto py-8 px-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href={`/cover-letter/${id}`}>
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-2xl font-bold">Cover Letter Preview</h1>
        </div>
        <Button onClick={handleDownload} disabled={loading || !pdfUrl}>
          <Download className="h-4 w-4 mr-1" />
          Download PDF
        </Button>
      </div>

      {loading ? (
        <div className="h-[800px] bg-muted rounded-lg animate-pulse" />
      ) : (
        <PdfViewer
          url={pdfUrl || undefined}
          filename={`cover-letter-${id}`}
        />
      )}
    </div>
  );
}
