"use client";

import { useState } from "react";
import { Download, Maximize2, Minimize2, FileCode2, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

interface CoverLetterPreviewProps {
  latexCode?: string;
  pdfUrl?: string | null;
  onDownload?: () => void;
  onEditLatex?: () => void;
  onCompile?: () => void;
  isCompiling?: boolean;
}

export default function CoverLetterPreview({
  pdfUrl,
  onDownload,
  onEditLatex,
  onCompile,
  isCompiling,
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
            <div className="text-center text-muted-foreground space-y-3">
              <FileCode2 className="h-12 w-12 mx-auto opacity-50" />
              <div>
                <p>No PDF compiled yet</p>
                <p className="text-sm">
                  The content on the left is ready — compile it to see the actual PDF
                </p>
              </div>
              {onCompile && (
                <Button onClick={onCompile} disabled={isCompiling}>
                  {isCompiling ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : null}
                  {isCompiling ? "Compiling..." : "Compile Preview"}
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
