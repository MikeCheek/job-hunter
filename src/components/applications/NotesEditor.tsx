"use client"

import { useState, useEffect, useRef } from "react"
import { Textarea } from "@/components/ui/textarea"

interface NotesEditorProps {
  value: string
  onBlur: (value: string) => void
  placeholder?: string
  maxLength?: number
}

export function NotesEditor({
  value,
  onBlur,
  placeholder = "Add notes about this application...",
  maxLength = 10000,
}: NotesEditorProps) {
  const [localValue, setLocalValue] = useState(value)
  const lastSaved = useRef(value)

  useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      setLocalValue(value)
      lastSaved.current = value
    })
  }, [value])

  function handleBlur() {
    if (localValue !== lastSaved.current) {
      onBlur(localValue)
      lastSaved.current = localValue
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Textarea
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value.slice(0, maxLength))}
        onBlur={handleBlur}
        placeholder={placeholder}
        rows={4}
      />
      <p className="text-xs text-muted-foreground text-right">
        {localValue.length}/{maxLength}
      </p>
    </div>
  )
}
