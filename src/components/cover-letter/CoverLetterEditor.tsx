"use client";

import { useState } from "react";
import { Edit, RotateCcw, Copy, Check } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface CoverLetterEditorProps {
  latexCode: string;
  onChange?: (code: string) => void;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
  readOnly?: boolean;
}

export default function CoverLetterEditor({
  latexCode,
  onChange,
  onRegenerate,
  isRegenerating = false,
  readOnly = false,
}: CoverLetterEditorProps) {
  const [isEditing, setIsEditing] = useState(!readOnly);
  const [copied, setCopied] = useState(false);

  // The text belongs to the page: regenerating or saving can replace it.
  const code = latexCode ?? "";
  const lines = code ? code.split("\n").length : 0;
  const chars = code?.length ?? 0;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleChange = (value: string) => {
    onChange?.(value);
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">LaTeX Editor</CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs">
              {lines} lines · {chars.toLocaleString()} chars
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={handleCopy}
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant={isEditing ? "default" : "outline"}
            size="sm"
            onClick={() => setIsEditing(!isEditing)}
          >
            <Edit className="h-4 w-4 mr-1" />
            {isEditing ? "Editing" : "Edit"}
          </Button>
          {onRegenerate && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRegenerate}
              disabled={isRegenerating}
            >
              <RotateCcw className={`h-4 w-4 mr-1 ${isRegenerating ? "animate-spin" : ""}`} />
              {isRegenerating ? "Regenerating..." : "Regenerate with AI"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        <Textarea
          value={code}
          onChange={(e) => handleChange(e.target.value)}
          readOnly={!isEditing}
          className="h-full min-h-[400px] font-mono text-sm leading-relaxed resize-none"
          placeholder="LaTeX code will appear here..."
        />
      </CardContent>
    </Card>
  );
}
