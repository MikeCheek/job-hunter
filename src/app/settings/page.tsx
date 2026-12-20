"use client";

import { PageContainer } from "@/components/layout/PageContainer"
import { useState, useEffect, useId, useRef } from "react";
import { Bell,
  Save,
  TestTube,
  Trash2,
  Download,
  Upload,
  Plus,
  X,
  Search,
  Database,
  Zap,
  Link2,
  BookOpen,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { RuleListEditor } from "@/components/shared/RuleListEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/lib/toast";
import { DEFAULT_CV_RULES, DEFAULT_COVER_LETTER_RULES } from "@/lib/services/latex/rules"

type AiProviderId = "openrouter" | "ollama" | "local-ai-lab";

const PROVIDER_LABELS: Record<AiProviderId, string> = {
  openrouter: "OpenRouter",
  ollama: "Ollama (Local)",
  "local-ai-lab": "Local AI Lab",
};

const SETTINGS_SECTIONS = [
  { id: "search-preferences", label: "Search preferences", icon: Search },
  { id: "alerts", label: "Alerts & reminders", icon: Bell },
  { id: "ai-provider", label: "AI provider", icon: Zap },
  { id: "document-rules", label: "Document rules", icon: BookOpen },
  { id: "integrations", label: "Integrations", icon: Link2 },
  { id: "data", label: "Data management", icon: Database },
];

interface SettingsData {
  aiProvider: AiProviderId;
  openrouter: {
    model: string;
  };
  ollama: {
    baseUrl: string;
    model: string;
  };
  "local-ai-lab": {
    baseUrl: string;
    model: string;
  };
  temperature: number;
  searchPreferences: {
    defaultKeywords: string[];
    defaultLocations: string[];
    excludeKeywords: string[];
    minMatchScore: number;
    indeedDomain: string;
  };
  alerts: {
    enabled: boolean;
    frequency: string;
    emailConfigured: boolean;
    followUps: boolean;
  };
  integrations: {
    // Secret inputs always start empty: the server never sends stored
    // secrets back, only whether they're set.
    githubToken: string;
    githubTokenSet: boolean;
    kaggleUsername: string;
    kaggleKey: string;
    kaggleKeySet: boolean;
    adzunaAppId: string;
    adzunaAppKey: string;
    adzunaAppKeySet: boolean;
  };
  contentRules: {
    cv: string[];
    coverLetter: string[];
  };
}

const ALERT_FREQUENCIES = { daily: "Every day", weekly: "Every week" };

const INDEED_COUNTRIES = [
  { domain: "www.indeed.com", label: "United States (indeed.com)" },
  { domain: "it.indeed.com", label: "Italy (it.indeed.com)" },
  { domain: "uk.indeed.com", label: "United Kingdom (uk.indeed.com)" },
  { domain: "de.indeed.com", label: "Germany (de.indeed.com)" },
  { domain: "fr.indeed.com", label: "France (fr.indeed.com)" },
  { domain: "es.indeed.com", label: "Spain (es.indeed.com)" },
  { domain: "nl.indeed.com", label: "Netherlands (nl.indeed.com)" },
  { domain: "ch.indeed.com", label: "Switzerland (ch.indeed.com)" },
  { domain: "ie.indeed.com", label: "Ireland (ie.indeed.com)" },
  { domain: "ca.indeed.com", label: "Canada (ca.indeed.com)" },
  { domain: "au.indeed.com", label: "Australia (au.indeed.com)" },
  { domain: "in.indeed.com", label: "India (in.indeed.com)" },
];

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsData>({
    aiProvider: "openrouter",
    openrouter: { model: "" },
    ollama: { baseUrl: "", model: "" },
    "local-ai-lab": { baseUrl: "", model: "" },
    temperature: 0.7,
    searchPreferences: {
      defaultKeywords: [],
      defaultLocations: [],
      excludeKeywords: [],
      minMatchScore: 50,
      indeedDomain: "www.indeed.com",
    },
    alerts: { enabled: false, frequency: "daily", emailConfigured: false, followUps: true },
    integrations: {
      githubToken: "",
      githubTokenSet: false,
      kaggleUsername: "",
      kaggleKey: "",
      kaggleKeySet: false,
      adzunaAppId: "",
      adzunaAppKey: "",
      adzunaAppKeySet: false,
    },
    contentRules: {
      cv: [...DEFAULT_CV_RULES],
      coverLetter: [...DEFAULT_COVER_LETTER_RULES],
    },
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<AiProviderId | null>(null);
  const [tagInput, setTagInput] = useState({ keywords: "", locations: "", exclude: "" });
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [restoring, setRestoring] = useState(false);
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
            "local-ai-lab": {
              baseUrl: data.localAiBaseUrl ?? prev["local-ai-lab"].baseUrl,
              model: data.localAiModel ?? prev["local-ai-lab"].model,
            },
            temperature: data.temperature ?? prev.temperature,
            searchPreferences: {
              defaultKeywords: data.defaultKeywords ?? prev.searchPreferences.defaultKeywords,
              defaultLocations: data.defaultLocations ?? prev.searchPreferences.defaultLocations,
              excludeKeywords: data.excludeKeywords ?? prev.searchPreferences.excludeKeywords,
              minMatchScore: data.minMatchScore ?? prev.searchPreferences.minMatchScore,
              indeedDomain: data.indeedDomain ?? prev.searchPreferences.indeedDomain,
            },
            alerts: {
              enabled: Boolean(data.emailAlerts),
              frequency: data.alertFrequency === "weekly" ? "weekly" : "daily",
              emailConfigured: Boolean(data.emailConfigured),
              followUps: data.followUpReminders !== false,
            },
            integrations: {
              githubToken: "",
              githubTokenSet: Boolean(data.githubTokenSet),
              kaggleUsername: data.kaggleUsername ?? prev.integrations.kaggleUsername,
              kaggleKey: "",
              kaggleKeySet: Boolean(data.kaggleKeySet),
              adzunaAppId: data.adzunaAppId ?? "",
              adzunaAppKey: "",
              adzunaAppKeySet: Boolean(data.adzunaAppKeySet),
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
          localAiBaseUrl: settings["local-ai-lab"].baseUrl,
          localAiModel: settings["local-ai-lab"].model,
          temperature: settings.temperature,
          defaultKeywords: settings.searchPreferences.defaultKeywords,
          defaultLocations: settings.searchPreferences.defaultLocations,
          excludeKeywords: settings.searchPreferences.excludeKeywords,
          minMatchScore: settings.searchPreferences.minMatchScore,
          indeedDomain: settings.searchPreferences.indeedDomain,
          emailAlerts: settings.alerts.enabled,
          alertFrequency: settings.alerts.frequency,
          followUpReminders: settings.alerts.followUps,
          // Empty = keep the stored value; null = clear it.
          githubToken: settings.integrations.githubTokenSet || settings.integrations.githubToken
            ? settings.integrations.githubToken
            : null,
          kaggleUsername: settings.integrations.kaggleUsername,
          kaggleKey: settings.integrations.kaggleKeySet || settings.integrations.kaggleKey
            ? settings.integrations.kaggleKey
            : null,
          adzunaAppId: settings.integrations.adzunaAppId,
          adzunaAppKey: settings.integrations.adzunaAppKeySet || settings.integrations.adzunaAppKey
            ? settings.integrations.adzunaAppKey
            : null,
          cvRules: settings.contentRules.cv,
          coverLetterRules: settings.contentRules.coverLetter,
        }),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      const saved = await res.json();
      setSettings((prev) => ({
        ...prev,
        integrations: {
          ...prev.integrations,
          githubToken: "",
          githubTokenSet: Boolean(saved.githubTokenSet),
          kaggleKey: "",
          kaggleKeySet: Boolean(saved.kaggleKeySet),
          adzunaAppKey: "",
          adzunaAppKeySet: Boolean(saved.adzunaAppKeySet),
        },
      }));
      toast.success("Settings saved successfully");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (provider: AiProviderId) => {
    setTesting(provider);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, config: settings[provider] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Connection failed");
      toast.success(data.message || `${PROVIDER_LABELS[provider]} connection successful`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `${PROVIDER_LABELS[provider]} connection failed`);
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

  const handleRestore = async () => {
    if (!backupFile) return;
    setRestoring(true);
    try {
      const res = await fetch("/api/settings/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: backupFile,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "The backup couldn't be restored");
      toast.success(`Backup restored: ${data.restored.job} jobs, ${data.restored.application} applications`);
      // Every page shows data that was just replaced.
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The backup couldn't be restored");
      setRestoring(false);
    } finally {
      setBackupFile(null);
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
    <PageContainer
      title="Settings"
      description="Manage search preferences, AI providers, and app data."
      className="max-w-6xl"
      actions={
        <Button onClick={handleSave} disabled={saving}>
          <Save className="h-4 w-4 mr-2" />
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="rounded-xl border bg-card p-3 lg:sticky lg:top-20">
          <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
            {SETTINGS_SECTIONS.map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Icon className="size-4 shrink-0 text-primary" />
                {label}
              </a>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-4 sm:space-y-5">
          <Card id="search-preferences" tabIndex={-1} className="scroll-mt-20 target:ring-primary/50">
            <CardHeader>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Search className="size-5 shrink-0 text-primary" />
                Search Preferences
              </h2>
              <CardDescription>
                Set defaults for new searches and the Jobs list.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <TagInput
                label="Default Keywords"
                tags={settings.searchPreferences.defaultKeywords}
                input={tagInput.keywords}
                onInputChange={(v) => setTagInput((prev) => ({ ...prev, keywords: v }))}
                onAdd={(v) => addTag("defaultKeywords", v)}
                onRemove={(i) => removeTag("defaultKeywords", i)}
                placeholder="e.g., React developer, ML engineer"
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
                description="Searches skip titles containing these keywords."
                tags={settings.searchPreferences.excludeKeywords}
                input={tagInput.exclude}
                onInputChange={(v) => setTagInput((prev) => ({ ...prev, exclude: v }))}
                onAdd={(v) => addTag("excludeKeywords", v)}
                onRemove={(i) => removeTag("excludeKeywords", i)}
                placeholder="e.g., Sales, Intern, Manager"
              />

              <div className="space-y-2">
                <Label htmlFor="settings-indeed-country">Indeed country</Label>
                <Select
                  value={settings.searchPreferences.indeedDomain}
                  onValueChange={(v) =>
                    v &&
                    setSettings((prev) => ({
                      ...prev,
                      searchPreferences: { ...prev.searchPreferences, indeedDomain: v },
                    }))
                  }
                >
                  <SelectTrigger id="settings-indeed-country">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INDEED_COUNTRIES.map((c) => (
                      <SelectItem key={c.domain} value={c.domain}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Used when a place doesn&apos;t say its country. Otherwise the results link to each country&apos;s own Indeed.</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="settings-match-score">Minimum match score</Label>
                  <span className="text-sm text-muted-foreground">
                    {settings.searchPreferences.minMatchScore}%
                  </span>
                </div>
                <input
                  id="settings-match-score"
                  aria-describedby="settings-match-score-help"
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
                <p id="settings-match-score-help" className="text-xs text-muted-foreground">Unscored jobs stay visible in the Jobs list.</p>
              </div>
            </CardContent>
          </Card>

          <Card id="alerts" tabIndex={-1} className="scroll-mt-20 target:ring-primary/50">
            <CardHeader>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Bell className="size-5 shrink-0 text-primary" />
                Alerts &amp; Reminders
              </h2>
              <CardDescription>
                Looks for new jobs with your saved searches, and reminds you to follow up on your applications.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="job-alerts">Look for new jobs automatically</Label>
                <Switch
                  id="job-alerts"
                  checked={settings.alerts.enabled}
                  onCheckedChange={(enabled) => setSettings((prev) => ({ ...prev, alerts: { ...prev.alerts, enabled } }))}
                />
              </div>
              <div className="space-y-2">
                <Label>How often</Label>
                <Select
                  items={ALERT_FREQUENCIES}
                  value={settings.alerts.frequency}
                  onValueChange={(v) => v && setSettings((prev) => ({ ...prev, alerts: { ...prev.alerts, frequency: v } }))}
                  disabled={!settings.alerts.enabled}
                >
                  <SelectTrigger aria-label="How often">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ALERT_FREQUENCIES).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs text-muted-foreground">
                {"Searches run only while the app is running. "}
                New jobs scored below your minimum match score are skipped.
              </p>
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="follow-up-reminders">Remind me on an application&apos;s follow-up date</Label>
                <Switch
                  id="follow-up-reminders"
                  checked={settings.alerts.followUps}
                  onCheckedChange={(followUps) => setSettings((prev) => ({ ...prev, alerts: { ...prev.alerts, followUps } }))}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Alerts and reminders appear in the notifications
                {settings.alerts.emailConfigured
                  ? " and are sent by email."
                  : ". To get them by email too, set SMTP_HOST and the other mail settings in the .env file."}
              </p>
            </CardContent>
          </Card>

          <Card id="ai-provider" tabIndex={-1} className="scroll-mt-20 target:ring-primary/50">
            <CardHeader>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Zap className="size-5 shrink-0 text-primary" />
                AI Provider Settings
              </h2>
              <CardDescription>Configure your AI provider and model preferences</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label>Default Provider</Label>
                <Select
                  items={PROVIDER_LABELS}
                  value={settings.aiProvider}
                  onValueChange={(v) =>
                    v && setSettings((prev) => ({ ...prev, aiProvider: v as AiProviderId }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PROVIDER_LABELS).map(([id, label]) => (
                      <SelectItem key={id} value={id}>
                        {label}
                      </SelectItem>
                    ))}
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
                      <code className="font-mono">localhost</code> or{" "}
                      <code className="font-mono">127.0.0.1</code> here, even if that&apos;s what
                      works when you check the endpoint in your own browser: from inside the app&apos;s
                      own container, both refer to that container itself, not your host machine or
                      the Ollama service running alongside it.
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

              {settings.aiProvider === "local-ai-lab" && (
                <div className="space-y-4 p-4 border rounded-lg">
                  <h3 className="font-medium">Local AI Lab Configuration</h3>
                  <div className="space-y-2">
                    <Label htmlFor="local-ai-url">Base URL</Label>
                    <div className="flex gap-2">
                      <Input
                        id="local-ai-url"
                        value={settings["local-ai-lab"].baseUrl}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            "local-ai-lab": { ...prev["local-ai-lab"], baseUrl: e.target.value },
                          }))
                        }
                        placeholder="http://localhost:3500/v1"
                      />
                      <Button
                        variant="outline"
                        onClick={() => handleTestConnection("local-ai-lab")}
                        disabled={testing === "local-ai-lab"}
                      >
                        <TestTube className="h-4 w-4 mr-1" />
                        {testing === "local-ai-lab" ? "Testing..." : "Test"}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Leave empty if Local AI Lab runs on this computer with its usual port. Your profile
                      and the job postings stay on your machine, and nothing counts against a quota.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="local-ai-model">Model</Label>
                    <Input
                      id="local-ai-model"
                      value={settings["local-ai-lab"].model}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          "local-ai-lab": { ...prev["local-ai-lab"], model: e.target.value },
                        }))
                      }
                      placeholder="Leave empty to use the model running in the Lab"
                    />
                    <p className="text-xs text-muted-foreground">
                      Requests run one at a time and are slower than in the cloud: a search that analyzes
                      several jobs can take some minutes. Choose the model and its context size in the Lab.
                    </p>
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

          <Card id="document-rules" tabIndex={-1} className="scroll-mt-20 target:ring-primary/50">
            <CardHeader>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <BookOpen className="size-5 shrink-0 text-primary" />
                CV &amp; Cover Letter Rules
              </h2>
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

          <Card id="integrations" tabIndex={-1} className="scroll-mt-20 target:ring-primary/50">
            <CardHeader>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Link2 className="size-5 shrink-0 text-primary" />
                Integrations
              </h2>
              <CardDescription>
                Keys for syncing GitHub and Kaggle from your Profile page and for searching Adzuna —
                configuring these here means you don&apos;t need to edit docker-compose or .env files.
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
                  placeholder={settings.integrations.githubTokenSet ? "Saved — leave blank to keep" : "ghp_..."}
                />
                {settings.integrations.githubTokenSet && (
                  <button
                    type="button"
                    className="self-start text-xs text-muted-foreground underline hover:text-foreground"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        integrations: { ...prev.integrations, githubToken: "", githubTokenSet: false },
                      }))
                    }
                  >
                    Remove saved token (on save)
                  </button>
                )}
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
                    placeholder={settings.integrations.kaggleKeySet ? "Saved — leave blank to keep" : "Kaggle API key"}
                  />
                  {settings.integrations.kaggleKeySet && (
                    <button
                      type="button"
                      className="self-start text-xs text-muted-foreground underline hover:text-foreground"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          integrations: { ...prev.integrations, kaggleKey: "", kaggleKeySet: false },
                        }))
                      }
                    >
                      Remove saved key (on save)
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Kaggle&apos;s API requires both a username and key together — that&apos;s inherent to
                how Kaggle authenticates, unlike GitHub&apos;s single token. Get both from{" "}
                kaggle.com/settings under &quot;API&quot;.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="adzuna-id">Adzuna Application ID</Label>
                  <Input
                    id="adzuna-id"
                    value={settings.integrations.adzunaAppId}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        integrations: { ...prev.integrations, adzunaAppId: e.target.value },
                      }))
                    }
                    placeholder="e.g. 1a2b3c4d"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="adzuna-key">Adzuna Application Key</Label>
                  <Input
                    id="adzuna-key"
                    type="password"
                    value={settings.integrations.adzunaAppKey}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        integrations: { ...prev.integrations, adzunaAppKey: e.target.value },
                      }))
                    }
                    placeholder={settings.integrations.adzunaAppKeySet ? "Saved — leave blank to keep" : "Adzuna key"}
                  />
                  {settings.integrations.adzunaAppKeySet && (
                    <button
                      type="button"
                      className="self-start text-xs text-muted-foreground underline hover:text-foreground"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          integrations: { ...prev.integrations, adzunaAppKey: "", adzunaAppKeySet: false },
                        }))
                      }
                    >
                      Remove saved key (on save)
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {"Adds Adzuna to the sources you can search. Register for free at "}
                <a href="https://developer.adzuna.com/signup" target="_blank" rel="noopener noreferrer" className="underline">
                  developer.adzuna.com
                </a>
                {"; your limits are shown in your account there."}
              </p>
            </CardContent>
          </Card>

          <Card id="data" tabIndex={-1} className="scroll-mt-20 target:ring-primary/50">
            <CardHeader>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Database className="size-5 shrink-0 text-primary" />
                Data Management
              </h2>
              <CardDescription>
                A backup has everything in one file: profile, jobs and scores, applications, companies, CVs, cover letters and settings.
                Keys and tokens are left out. Keep it private.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" render={<a href="/api/settings/backup" download />} nativeButton={false}>
                  <Download className="h-4 w-4 mr-2" />
                  Download Backup
                </Button>
                <Button variant="outline" onClick={() => backupInput.current?.click()} disabled={restoring}>
                  <Upload className="h-4 w-4 mr-2" />
                  {restoring ? "Restoring..." : "Restore Backup"}
                </Button>
                <input
                  ref={backupInput}
                  type="file"
                  accept="application/json,.json"
                  aria-label="Backup file"
                  className="hidden"
                  onChange={(e) => {
                    setBackupFile(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
              </div>

              <div className="space-y-2 border-t pt-4">
                <h3 className="font-semibold">Clear stored data</h3>
                <p className="text-sm text-muted-foreground">Permanently remove your profile, jobs, applications, and other app data.</p>
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() => setShowClearConfirm(true)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Clear All Data
                </Button>
              </div>

              {backupFile && (
                <div className="p-4 border border-destructive rounded-lg bg-destructive/10">
                  <p className="text-sm font-medium text-destructive mb-3">
                    {`Everything in the app now is replaced with what's in ${backupFile.name}. This can't be undone: download a backup first if you might need it.`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="destructive" size="sm" onClick={handleRestore} disabled={restoring}>
                      Yes, replace everything
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setBackupFile(null)} disabled={restoring}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {showClearConfirm && (
                <div className="p-4 border border-destructive rounded-lg bg-destructive/10">
                  <p className="text-sm font-medium text-destructive mb-3">
                    This action cannot be undone. All your data will be permanently deleted.
                  </p>
                  <div className="flex flex-wrap gap-2">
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

          <div className="flex justify-end">
            <Button onClick={handleSave} disabled={saving}>
              <Save /> {saving ? "Saving..." : "Save Settings"}
            </Button>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

function TagInput({
  label,
  description,
  tags,
  input,
  onInputChange,
  onAdd,
  onRemove,
  placeholder,
}: {
  label: string;
  description?: string;
  tags: string[];
  input: string;
  onInputChange: (value: string) => void;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
  placeholder: string;
}) {
  const id = useId();
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onAdd(input);
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {description && <p id={`${id}-help`} className="text-xs text-muted-foreground">{description}</p>}
      <div className="flex gap-2">
        <Input
          id={id}
          aria-describedby={description ? `${id}-help` : undefined}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`Add to ${label.toLowerCase()}`}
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
                aria-label={`Remove ${tag}`}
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
