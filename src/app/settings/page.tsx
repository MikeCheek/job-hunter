"use client";

import { useState, useEffect } from "react";
import {
  Settings,
  Save,
  TestTube,
  Trash2,
  Download,
  Plus,
  X,
  Bell,
  Search,
  Database,
  Zap,
  Link2,
  BookOpen,
  RotateCcw,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface SettingsData {
  aiProvider: "openrouter" | "ollama";
  openrouter: {
    model: string;
  };
  ollama: {
    baseUrl: string;
    model: string;
  };
  temperature: number;
  searchPreferences: {
    defaultKeywords: string[];
    defaultLocations: string[];
    excludeKeywords: string[];
    minMatchScore: number;
  };
  notifications: {
    emailAlerts: boolean;
    alertFrequency: "daily" | "weekly" | "realtime";
  };
  integrations: {
    githubToken: string;
    kaggleUsername: string;
    kaggleKey: string;
  };
  contentRules: {
    cv: string[];
    coverLetter: string[];
  };
}

const DEFAULT_CV_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Include at most 3 of the most relevant projects",
  "Always include education and work experience sections",
  "Highlight experience and skills tailored to the specific position being applied for",
  "List skills most relevant to the position first, then other skills",
  "Include a brief mention of soft skills and personal interests",
];

const DEFAULT_COVER_LETTER_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Tailor the tone and content to the specific position and company",
  "Reference specific, genuine connections between the candidate's background and the role — avoid generic phrasing",
];

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsData>({
    aiProvider: "openrouter",
    openrouter: { model: "" },
    ollama: { baseUrl: "", model: "" },
    temperature: 0.7,
    searchPreferences: {
      defaultKeywords: [],
      defaultLocations: [],
      excludeKeywords: [],
      minMatchScore: 50,
    },
    notifications: {
      emailAlerts: false,
      alertFrequency: "daily",
    },
    integrations: {
      githubToken: "",
      kaggleUsername: "",
      kaggleKey: "",
    },
    contentRules: {
      cv: [...DEFAULT_CV_RULES],
      coverLetter: [...DEFAULT_COVER_LETTER_RULES],
    },
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<"openrouter" | "ollama" | null>(null);
  const [tagInput, setTagInput] = useState({ keywords: "", locations: "", exclude: "" });
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [freeModels, setFreeModels] = useState<Array<{ id: string; name: string }>>([
    // Minimal fallback shown only if the live fetch below fails — kept
    // small since any hardcoded list here will eventually go stale the
    // same way the old one did.
    { id: "nvidia/nemotron-3-ultra-550b-a55b:free", name: "NVIDIA Nemotron 3 Ultra (free)" },
  ]);
  const [loadingModels, setLoadingModels] = useState(true);

  useEffect(() => {
    async function fetchFreeModels() {
      try {
        const res = await fetch("/api/settings/openrouter-models");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.models) && data.models.length > 0) {
            setFreeModels(data.models.map((m: { id: string; name: string }) => ({ id: m.id, name: m.name })));
          }
        }
      } catch {
        // Keep the fallback list
      } finally {
        setLoadingModels(false);
      }
    }
    fetchFreeModels();
  }, []);

  useEffect(() => {
    async function fetchSettings() {
      try {
        const res = await fetch("/api/settings");
        if (res.ok) {
          const data = await res.json();
          setSettings((prev) => ({
            ...prev,
            aiProvider: data.defaultAiProvider ?? prev.aiProvider,
            openrouter: {
              model: data.openrouterModel ?? prev.openrouter.model,
            },
            ollama: {
              baseUrl: data.ollamaBaseUrl ?? prev.ollama.baseUrl,
              model: data.ollamaModel ?? prev.ollama.model,
            },
            temperature: data.temperature ?? prev.temperature,
            searchPreferences: {
              defaultKeywords: data.defaultKeywords ?? prev.searchPreferences.defaultKeywords,
              defaultLocations: data.defaultLocations ?? prev.searchPreferences.defaultLocations,
              excludeKeywords: data.excludeKeywords ?? prev.searchPreferences.excludeKeywords,
              minMatchScore: data.minMatchScore ?? prev.searchPreferences.minMatchScore,
            },
            notifications: {
              emailAlerts: data.emailAlerts ?? prev.notifications.emailAlerts,
              alertFrequency: data.alertFrequency ?? prev.notifications.alertFrequency,
            },
            integrations: {
              githubToken: data.githubToken ?? prev.integrations.githubToken,
              kaggleUsername: data.kaggleUsername ?? prev.integrations.kaggleUsername,
              kaggleKey: data.kaggleKey ?? prev.integrations.kaggleKey,
            },
            contentRules: {
              cv: data.cvRules ?? prev.contentRules.cv,
              coverLetter: data.coverLetterRules ?? prev.contentRules.coverLetter,
            },
          }));
        }
      } catch {
        // Use defaults
      } finally {
        setLoading(false);
      }
    }
    fetchSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultAiProvider: settings.aiProvider,
          openrouterModel: settings.openrouter.model,
          ollamaBaseUrl: settings.ollama.baseUrl,
          ollamaModel: settings.ollama.model,
          temperature: settings.temperature,
          defaultKeywords: settings.searchPreferences.defaultKeywords,
          defaultLocations: settings.searchPreferences.defaultLocations,
          excludeKeywords: settings.searchPreferences.excludeKeywords,
          minMatchScore: settings.searchPreferences.minMatchScore,
          emailAlerts: settings.notifications.emailAlerts,
          alertFrequency: settings.notifications.alertFrequency,
          githubToken: settings.integrations.githubToken,
          kaggleUsername: settings.integrations.kaggleUsername,
          kaggleKey: settings.integrations.kaggleKey,
          cvRules: settings.contentRules.cv,
          coverLetterRules: settings.contentRules.coverLetter,
        }),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      toast.success("Settings saved successfully");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (provider: "openrouter" | "ollama") => {
    setTesting(provider);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, config: settings[provider] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Connection failed");
      toast.success(`${provider} connection successful`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `${provider} connection failed`);
    } finally {
      setTesting(null);
    }
  };

  const addTag = (field: "defaultKeywords" | "defaultLocations" | "excludeKeywords", value: string) => {
    if (!value.trim()) return;
    setSettings((prev) => ({
      ...prev,
      searchPreferences: {
        ...prev.searchPreferences,
        [field]: [...prev.searchPreferences[field], value.trim()],
      },
    }));
    if (field === "defaultKeywords") setTagInput((prev) => ({ ...prev, keywords: "" }));
    if (field === "defaultLocations") setTagInput((prev) => ({ ...prev, locations: "" }));
    if (field === "excludeKeywords") setTagInput((prev) => ({ ...prev, exclude: "" }));
  };

  const removeTag = (field: "defaultKeywords" | "defaultLocations" | "excludeKeywords", index: number) => {
    setSettings((prev) => ({
      ...prev,
      searchPreferences: {
        ...prev.searchPreferences,
        [field]: prev.searchPreferences[field].filter((_, i) => i !== index),
      },
    }));
  };

  const [ruleInput, setRuleInput] = useState({ cv: "", coverLetter: "" });

  const addRule = (field: "cv" | "coverLetter", value: string) => {
    if (!value.trim()) return;
    setSettings((prev) => ({
      ...prev,
      contentRules: {
        ...prev.contentRules,
        [field]: [...prev.contentRules[field], value.trim()],
      },
    }));
    setRuleInput((prev) => ({ ...prev, [field]: "" }));
  };

  const removeRule = (field: "cv" | "coverLetter", index: number) => {
    setSettings((prev) => ({
      ...prev,
      contentRules: {
        ...prev.contentRules,
        [field]: prev.contentRules[field].filter((_, i) => i !== index),
      },
    }));
  };

  const resetRules = (field: "cv" | "coverLetter") => {
    setSettings((prev) => ({
      ...prev,
      contentRules: {
        ...prev.contentRules,
        [field]: field === "cv" ? [...DEFAULT_CV_RULES] : [...DEFAULT_COVER_LETTER_RULES],
      },
    }));
  };

  const handleExportData = async () => {
    try {
      const res = await fetch("/api/settings/export");
      if (!res.ok) throw new Error("Export failed");
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "job-finder-settings.json";
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Data exported successfully");
    } catch {
      toast.error("Failed to export data");
    }
  };

  const handleClearData = async () => {
    try {
      const res = await fetch("/api/settings/clear", { method: "DELETE" });
      if (!res.ok) throw new Error("Clear failed");
      toast.success("All data cleared");
      setShowClearConfirm(false);
    } catch {
      toast.error("Failed to clear data");
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="space-y-4">
          <div className="h-8 bg-muted rounded w-48 animate-pulse" />
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 bg-muted rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 space-y-8 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-muted-foreground">Configure your job finder preferences</p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          <Save className="h-4 w-4 mr-2" />
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5" />
            AI Provider Settings
          </CardTitle>
          <CardDescription>Configure your AI provider and model preferences</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Default Provider</Label>
            <Select
              value={settings.aiProvider}
              onValueChange={(v) =>
                v && setSettings((prev) => ({ ...prev, aiProvider: v as "openrouter" | "ollama" }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="openrouter">OpenRouter</SelectItem>
                <SelectItem value="ollama">Ollama (Local)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {settings.aiProvider === "openrouter" && (
            <div className="space-y-4 p-4 border rounded-lg">
              <h3 className="font-medium">OpenRouter Configuration</h3>
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">
                  The API key is set via the <code className="font-mono">OPENROUTER_API_KEY</code>{" "}
                  environment variable, not here — see your <code className="font-mono">.env</code>{" "}
                  file or docker-compose configuration.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleTestConnection("openrouter")}
                  disabled={testing === "openrouter"}
                >
                  <TestTube className="h-4 w-4 mr-1" />
                  {testing === "openrouter" ? "Testing..." : "Test"}
                </Button>
              </div>
              <div className="space-y-2">
                <Label>Model</Label>
                <Input
                  value={settings.openrouter.model}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      openrouter: { ...prev.openrouter, model: e.target.value },
                    }))
                  }
                  placeholder="e.g. openai/gpt-4o, or any OpenRouter model ID"
                />
                <div className="flex items-center gap-2">
                  <Select
                    onValueChange={(v: string | null) => {
                      if (!v) return
                      setSettings((prev) => ({
                        ...prev,
                        openrouter: { ...prev.openrouter, model: v },
                      }))
                    }}
                  >
                    <SelectTrigger size="sm" className="w-auto">
                      <SelectValue placeholder={loadingModels ? "Loading free models..." : "Quick-pick a free model..."} />
                    </SelectTrigger>
                    <SelectContent>
                      {freeModels.map((model) => (
                        <SelectItem key={model.id} value={model.id}>
                          {model.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Type any OpenRouter model ID directly above, or pick a currently-free one here.
                  </p>
                </div>
                {!loadingModels &&
                  settings.openrouter.model &&
                  !freeModels.some((m) => m.id === settings.openrouter.model) && (
                    <p className="text-xs text-muted-foreground">
                      &quot;{settings.openrouter.model}&quot; isn&apos;t in the current free-model
                      list — that&apos;s fine if it&apos;s a paid model you intend to use, but if you
                      expected it to be free, double check it&apos;s still a valid, current model ID.
                    </p>
                  )}
              </div>
            </div>
          )}

          {settings.aiProvider === "ollama" && (
            <div className="space-y-4 p-4 border rounded-lg">
              <h3 className="font-medium">Ollama Configuration</h3>
              <div className="space-y-2">
                <Label>Base URL</Label>
                <div className="flex gap-2">
                  <Input
                    value={settings.ollama.baseUrl}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        ollama: { ...prev.ollama, baseUrl: e.target.value },
                      }))
                    }
                    placeholder="Leave empty to use OLLAMA_BASE_URL from the environment"
                  />
                  <Button
                    variant="outline"
                    onClick={() => handleTestConnection("ollama")}
                    disabled={testing === "ollama"}
                  >
                    <TestTube className="h-4 w-4 mr-1" />
                    {testing === "ollama" ? "Testing..." : "Test"}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  If using docker-compose as provided, this defaults to{" "}
                  <code className="font-mono">http://ollama:11434</code> (the bundled Ollama
                  service) — leave this blank unless you need to override it. Do not use{" "}
                  <code className="font-mono">localhost</code> here: from inside the app&apos;s
                  container, that refers to the container itself, not your host machine or the
                  Ollama service.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Model</Label>
                <Input
                  value={settings.ollama.model}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      ollama: { ...prev.ollama, model: e.target.value },
                    }))
                  }
                  placeholder="Leave empty to use OLLAMA_MODEL from the environment (e.g. llama3.1)"
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Temperature</Label>
              <span className="text-sm text-muted-foreground">{settings.temperature}</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={settings.temperature}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, temperature: parseFloat(e.target.value) }))
              }
              className="w-full"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Precise (0)</span>
              <span>Creative (1)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5" />
            Integrations
          </CardTitle>
          <CardDescription>
            Credentials for syncing GitHub and Kaggle from your Profile page — configuring these
            here means you don&apos;t need to edit docker-compose or .env files.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <Label>GitHub Token</Label>
            <Input
              type="password"
              value={settings.integrations.githubToken}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  integrations: { ...prev.integrations, githubToken: e.target.value },
                }))
              }
              placeholder="ghp_..."
            />
            <p className="text-xs text-muted-foreground">
              A personal access token lets sync detect your username automatically (no need to
              type it) and raises GitHub&apos;s API rate limit. Create one at{" "}
              github.com/settings/tokens — no special scopes needed for public repos.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Kaggle Username</Label>
              <Input
                value={settings.integrations.kaggleUsername}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    integrations: { ...prev.integrations, kaggleUsername: e.target.value },
                  }))
                }
                placeholder="your-kaggle-username"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Kaggle API Key</Label>
              <Input
                type="password"
                value={settings.integrations.kaggleKey}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    integrations: { ...prev.integrations, kaggleKey: e.target.value },
                  }))
                }
                placeholder="Kaggle API key"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Kaggle&apos;s API requires both a username and key together — that&apos;s inherent to
            how Kaggle authenticates, unlike GitHub&apos;s single token. Get both from{" "}
            kaggle.com/settings under &quot;API&quot;.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            CV &amp; Cover Letter Rules
          </CardTitle>
          <CardDescription>
            Rules the AI must follow when generating your CV and cover letter. Add, remove, or
            edit these however you like — they&apos;re sent as instructions on every generation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <RuleListEditor
            label="CV Rules"
            rules={settings.contentRules.cv}
            input={ruleInput.cv}
            onInputChange={(v) => setRuleInput((prev) => ({ ...prev, cv: v }))}
            onAdd={(v) => addRule("cv", v)}
            onRemove={(i) => removeRule("cv", i)}
            onReset={() => resetRules("cv")}
            placeholder="e.g., Maximum 2 pages for senior roles"
          />
          <RuleListEditor
            label="Cover Letter Rules"
            rules={settings.contentRules.coverLetter}
            input={ruleInput.coverLetter}
            onInputChange={(v) => setRuleInput((prev) => ({ ...prev, coverLetter: v }))}
            onAdd={(v) => addRule("coverLetter", v)}
            onRemove={(i) => removeRule("coverLetter", i)}
            onReset={() => resetRules("coverLetter")}
            placeholder="e.g., Keep the tone formal"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" />
            Search Preferences
          </CardTitle>
          <CardDescription>Set default search parameters for job hunting</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <TagInput
            label="Default Keywords"
            tags={settings.searchPreferences.defaultKeywords}
            input={tagInput.keywords}
            onInputChange={(v) => setTagInput((prev) => ({ ...prev, keywords: v }))}
            onAdd={(v) => addTag("defaultKeywords", v)}
            onRemove={(i) => removeTag("defaultKeywords", i)}
            placeholder="e.g., React, TypeScript, Remote"
          />

          <TagInput
            label="Default Locations"
            tags={settings.searchPreferences.defaultLocations}
            input={tagInput.locations}
            onInputChange={(v) => setTagInput((prev) => ({ ...prev, locations: v }))}
            onAdd={(v) => addTag("defaultLocations", v)}
            onRemove={(i) => removeTag("defaultLocations", i)}
            placeholder="e.g., New York, Remote, San Francisco"
          />

          <TagInput
            label="Exclude Keywords"
            tags={settings.searchPreferences.excludeKeywords}
            input={tagInput.exclude}
            onInputChange={(v) => setTagInput((prev) => ({ ...prev, exclude: v }))}
            onAdd={(v) => addTag("excludeKeywords", v)}
            onRemove={(i) => removeTag("excludeKeywords", i)}
            placeholder="e.g., Senior, Lead, Manager"
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Minimum Match Score</Label>
              <span className="text-sm text-muted-foreground">
                {settings.searchPreferences.minMatchScore}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={settings.searchPreferences.minMatchScore}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  searchPreferences: {
                    ...prev.searchPreferences,
                    minMatchScore: parseInt(e.target.value),
                  },
                }))
              }
              className="w-full"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Show all</span>
              <span>Best matches only</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Notification Settings
          </CardTitle>
          <CardDescription>Configure how you receive job alerts</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>Email Alerts</Label>
              <p className="text-sm text-muted-foreground">Receive email notifications for new jobs</p>
            </div>
            <Switch
              checked={settings.notifications.emailAlerts}
              onCheckedChange={(checked) =>
                setSettings((prev) => ({
                  ...prev,
                  notifications: { ...prev.notifications, emailAlerts: checked },
                }))
              }
            />
          </div>

          <Separator />

          <div className="space-y-2">
            <Label>Alert Frequency</Label>
            <Select
              value={settings.notifications.alertFrequency}
              onValueChange={(v) =>
                v && setSettings((prev) => ({
                  ...prev,
                  notifications: { ...prev.notifications, alertFrequency: v as "daily" | "weekly" | "realtime" },
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="realtime">Real-time</SelectItem>
                <SelectItem value="daily">Daily Digest</SelectItem>
                <SelectItem value="weekly">Weekly Summary</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Data Management
          </CardTitle>
          <CardDescription>Export or clear your data</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleExportData}>
              <Download className="h-4 w-4 mr-2" />
              Export Profile Data
            </Button>
            <Button
              variant="destructive"
              onClick={() => setShowClearConfirm(true)}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Clear All Data
            </Button>
          </div>

          {showClearConfirm && (
            <div className="p-4 border border-destructive rounded-lg bg-destructive/10">
              <p className="text-sm font-medium text-destructive mb-3">
                This action cannot be undone. All your data will be permanently deleted.
              </p>
              <div className="flex gap-2">
                <Button variant="destructive" size="sm" onClick={handleClearData}>
                  Yes, clear everything
                </Button>
                <Button variant="outline" size="sm" onClick={() => setShowClearConfirm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RuleListEditor({
  label,
  rules,
  input,
  onInputChange,
  onAdd,
  onRemove,
  onReset,
  placeholder,
}: {
  label: string;
  rules: string[];
  input: string;
  onInputChange: (value: string) => void;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
  onReset: () => void;
  placeholder: string;
}) {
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

function TagInput({
  label,
  tags,
  input,
  onInputChange,
  onAdd,
  onRemove,
  placeholder,
}: {
  label: string;
  tags: string[];
  input: string;
  onInputChange: (value: string) => void;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
  placeholder: string;
}) {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onAdd(input);
    }
  };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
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
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map((tag, index) => (
            <Badge key={index} variant="secondary" className="gap-1">
              {tag}
              <Button
                variant="ghost"
                size="icon"
                className="h-4 w-4 p-0 hover:bg-transparent"
                onClick={() => onRemove(index)}
              >
                <X className="h-3 w-3" />
              </Button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
