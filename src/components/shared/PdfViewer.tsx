"use client";

import { useState } from "react";
import { Download, Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface PdfViewerProps {
  url?: string;
  base64?: string;
  filename?: string;
  className?: string;
}

export default function PdfViewer({ url, base64, filename = "document", className }: PdfViewerProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const pdfSrc = base64
    ? `data:application/pdf;base64,${base64}`
    : url;

  const handleDownload = () => {
    if (!pdfSrc) return;

    if (base64) {
      const byteCharacters = atob(base64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: "application/pdf" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${filename}.pdf`;
      link.click();
      URL.revokeObjectURL(link.href);
    } else if (url) {
      const link = document.createElement("a");
      link.href = url;
      link.download = `${filename}.pdf`;
      link.click();
    }
  };

  if (!pdfSrc) {
    return (
      <Card className={cn("flex items-center justify-center h-64", className)}>
        <CardContent className="py-12 text-center text-muted-foreground">
          <p>No PDF available</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={cn("relative", isFullscreen && "fixed inset-0 z-50 bg-background")}>
      <div className="absolute top-2 right-2 z-10 flex gap-1">
        <Button variant="secondary" size="icon" className="h-8 w-8" onClick={handleDownload}>
          <Download className="h-4 w-4" />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          className="h-8 w-8"
          onClick={() => setIsFullscreen(!isFullscreen)}
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </Button>
      </div>
      <iframe
        src={pdfSrc}
        className={cn(
          "w-full border rounded-md",
          isFullscreen ? "h-full" : "h-[600px]"
        )}
        title="PDF Viewer"
      />
    </div>
  );
}
