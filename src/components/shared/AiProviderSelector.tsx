"use client"

import * as React from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"

type AiProvider = "openrouter" | "ollama"

interface AiProviderConfig {
  provider: AiProvider
  apiKey?: string
  baseUrl?: string
  model?: string
  useLocal: boolean
}

interface AiProviderSelectorProps {
  value: AiProviderConfig
  onChange: (config: AiProviderConfig) => void
}

const openrouterModels = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "anthropic/claude-sonnet-4",
  "anthropic/claude-3.5-haiku",
  "openai/gpt-4o",
  "openai/gpt-4o-mini",
  "google/gemini-2.0-flash-001",
  "meta-llama/llama-3.1-70b-instruct",
]

const ollamaModels = [
  "llama3.1",
  "mistral",
  "codellama",
  "phi3",
  "gemma2",
]

export function AiProviderSelector({
  value,
  onChange,
}: AiProviderSelectorProps) {
  const models =
    value.provider === "openrouter" ? openrouterModels : ollamaModels

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="text-base">AI Provider</Label>
            <p className="text-sm text-muted-foreground">
              Choose which AI service to use for job matching and analysis
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="use-local" className="text-sm text-muted-foreground">
              Local
            </Label>
            <Switch
              id="use-local"
              checked={value.useLocal}
              onCheckedChange={(checked) =>
                onChange({
                  ...value,
                  useLocal: checked,
                  provider: checked ? "ollama" : "openrouter",
                })
              }
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="provider">Provider</Label>
          <Select
            value={value.provider}
            onValueChange={(val) =>
              onChange({ ...value, provider: val as AiProvider, model: "" })
            }
          >
            <SelectTrigger className="w-full" id="provider">
              <SelectValue placeholder="Select a provider" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="openrouter">OpenRouter</SelectItem>
              <SelectItem value="ollama">Ollama (Local)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        {value.provider === "openrouter" && (
          <div className="space-y-2">
            <Label htmlFor="api-key">API Key</Label>
            <Input
              id="api-key"
              type="password"
              placeholder="sk-or-..."
              value={value.apiKey || ""}
              onChange={(e) =>
                onChange({ ...value, apiKey: e.target.value })
              }
            />
            <p className="text-xs text-muted-foreground">
              Get your API key from{" "}
              <a
                href="https://openrouter.ai/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                openrouter.ai/keys
              </a>
            </p>
          </div>
        )}

        {value.provider === "ollama" && (
          <div className="space-y-2">
            <Label htmlFor="base-url">Base URL</Label>
            <Input
              id="base-url"
              placeholder="http://localhost:11434"
              value={value.baseUrl || ""}
              onChange={(e) =>
                onChange({ ...value, baseUrl: e.target.value })
              }
            />
            <p className="text-xs text-muted-foreground">
              Default: http://localhost:11434
            </p>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="model">Model</Label>
          <Select
            value={value.model || ""}
            onValueChange={(val) => val && onChange({ ...value, model: val })}
          >
            <SelectTrigger className="w-full" id="model">
              <SelectValue placeholder="Select a model" />
            </SelectTrigger>
            <SelectContent>
              {models.map((model) => (
                <SelectItem key={model} value={model}>
                  {model}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  )
}
