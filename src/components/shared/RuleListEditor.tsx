"use client";

import { Plus, RotateCcw, X } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface RuleListEditorProps {
  label: string;
  rules: string[];
  input: string;
  onInputChange: (value: string) => void;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
  onReset: () => void;
  placeholder: string;
}

export function RuleListEditor({
  label,
  rules,
  input,
  onInputChange,
  onAdd,
  onRemove,
  onReset,
  placeholder,
}: RuleListEditorProps) {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onAdd(input);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <Button type="button" variant="ghost" size="sm" onClick={onReset} className="h-auto py-1 text-xs">
          <RotateCcw className="h-3 w-3" />
          Reset to default
        </Button>
      </div>
      {rules.length > 0 && (
        <ul className="space-y-1.5">
          {rules.map((rule, index) => (
            <li
              key={index}
              className="flex items-start justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm"
            >
              <span className="flex-1">{rule}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-5 w-5 shrink-0 p-0"
                onClick={() => onRemove(index)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onAdd(input)}
          disabled={!input.trim()}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
