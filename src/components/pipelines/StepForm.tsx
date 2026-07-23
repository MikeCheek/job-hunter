"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const PRESET_COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#3b82f6",
]

interface StepFormProps {
  steps: { name: string; color?: string }[]
  onChange: (steps: { name: string; color?: string }[]) => void
  singleMode?: boolean
  onSingleSubmit?: (name: string, color?: string) => void
  submitting?: boolean
}

export function StepForm({
  steps,
  onChange,
  singleMode = false,
  onSingleSubmit,
  submitting = false,
}: StepFormProps) {
  const [singleName, setSingleName] = useState("")
  const [singleColor, setSingleColor] = useState(PRESET_COLORS[0])

  function addStep() {
    onChange([...steps, { name: "", color: PRESET_COLORS[steps.length % PRESET_COLORS.length] }])
  }

  function updateStep(index: number, name: string, color?: string) {
    const updated = steps.map((s, i) => (i === index ? { name, color: color ?? s.color } : s))
    onChange(updated)
  }

  function removeStep(index: number) {
    onChange(steps.filter((_, i) => i !== index))
  }

  function handleSingleSubmit() {
    if (!singleName.trim()) return
    onSingleSubmit?.(singleName, singleColor)
    setSingleName("")
  }

  if (singleMode) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <Label>Step Name</Label>
          <Input
            value={singleName}
            onChange={(e) => setSingleName(e.target.value)}
            placeholder="e.g. Technical Interview"
            onKeyDown={(e) => e.key === "Enter" && handleSingleSubmit()}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label>Color</Label>
          <div className="flex items-center gap-1.5">
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                className={cn(
                  "size-6 rounded-full border-2 transition-all",
                  singleColor === c ? "border-foreground scale-110" : "border-transparent"
                )}
                style={{ backgroundColor: c }}
                onClick={() => setSingleColor(c)}
              />
            ))}
          </div>
        </div>
        {onSingleSubmit && (
          <Button onClick={handleSingleSubmit} disabled={!singleName.trim() || submitting}>
            <Plus className="size-3.5 mr-1" />
            Add Step
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <Label>Steps</Label>
      {steps.map((step, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{i + 1}.</span>
          <div className="flex items-center gap-1.5">
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                className={cn(
                  "size-4 rounded-full border-2 transition-all",
                  step.color === c ? "border-foreground scale-110" : "border-transparent"
                )}
                style={{ backgroundColor: c }}
                onClick={() => updateStep(i, step.name, c)}
              />
            ))}
          </div>
          <Input
            value={step.name}
            onChange={(e) => updateStep(i, e.target.value, step.color)}
            placeholder="Step name"
            className="flex-1"
          />
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => removeStep(i)}
            className="shrink-0"
          >
            <Trash2 className="size-3.5 text-destructive" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={addStep}>
        <Plus className="size-3.5 mr-1" />
        Add Step
      </Button>
    </div>
  )
}
