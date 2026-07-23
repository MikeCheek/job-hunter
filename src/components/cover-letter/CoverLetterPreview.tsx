"use client";

import { useState } from "react";
import { Download, Maximize2, Minimize2, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

interface CoverLetterPreviewProps {
  latexCode?: string;
  pdfUrl?: string | null;
  onDownload?: () => void;
  onEditLatex?: () => void;
}

export default function CoverLetterPreview({
  latexCode,
  pdfUrl,
  onDownload,
  onEditLatex,
}: CoverLetterPreviewProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  return (
    <Card className={`h-full flex flex-col ${isFullscreen ? "fixed inset-0 z-50" : ""}`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Cover Letter Preview</CardTitle>
          <div className="flex items-center gap-2">
            {onEditLatex && (
              <Button variant="outline" size="sm" onClick={onEditLatex}>
                Edit LaTeX
              </Button>
            )}
            {pdfUrl && (
              <Button variant="outline" size="sm" onClick={onDownload}>
                <Download className="h-4 w-4 mr-1" />
                Download PDF
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setIsFullscreen(!isFullscreen)}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        {pdfUrl ? (
          <ScrollArea className="h-full">
            <iframe
              src={pdfUrl}
              className="w-full h-[600px] border rounded-md"
              title="Cover Letter Preview"
            />
          </ScrollArea>
        ) : (
          <div className="h-full min-h-[400px] border rounded-md flex items-center justify-center bg-muted/50">
            <div className="text-center text-muted-foreground">
              <ExternalLink className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No preview available</p>
              <p className="text-sm">Generate or upload a cover letter to see preview</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
