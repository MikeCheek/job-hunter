"use client";

import { useState, useEffect } from "react";
import { FileText, Download, Trash2, Calendar, Briefcase } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface CoverLetterVersion {
  id: string;
  name: string;
  jobTitle?: string;
  company?: string;
  createdAt: string;
  pdfUrl?: string;
}

interface CoverLetterVersionsListProps {
  onSelect?: (id: string) => void;
  onDelete?: (id: string) => void;
  onDownload?: (id: string) => void;
  refreshKey?: number;
}

export default function CoverLetterVersionsList({
  onSelect,
  onDelete,
  onDownload,
  refreshKey,
}: CoverLetterVersionsListProps) {
  const [versions, setVersions] = useState<CoverLetterVersion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchVersions() {
      try {
        const res = await fetch("/api/cover-letter/versions");
        if (!res.ok) throw new Error("Failed to fetch versions");
        const data = await res.json();
        setVersions(data);
      } catch {
        setVersions([]);
      } finally {
        setLoading(false);
      }
    }
    fetchVersions();
  }, [refreshKey]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Saved Versions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-muted rounded animate-pulse" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Saved Versions ({versions.length})</CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="max-h-[400px]">
          {versions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No saved versions yet</p>
              <p className="text-sm">Create your first cover letter to see it here</p>
            </div>
          ) : (
            <div className="space-y-2">
              {versions.map((version) => (
                <div
                  key={version.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                  onClick={() => onSelect?.(version.id)}
                >
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">{version.name}</p>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        {version.jobTitle && version.company && (
                          <span className="flex items-center gap-1">
                            <Briefcase className="h-3 w-3" />
                            {version.jobTitle} at {version.company}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDate(version.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {version.jobTitle && (
                      <Badge variant="secondary" className="text-xs mr-2">
                        Tailored
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDownload?.(version.id);
                      }}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete?.(version.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
