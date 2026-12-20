// The search UI offers fixed values ("Mid-Senior level", "full-time"), but
// the AI prompt parser can return free text ("senior", "Full time") — both
// are normalized to canonical buckets here so each board can map them to
// its own query parameters.
export type SeniorityBucket = "internship" | "entry" | "associate" | "mid-senior" | "director" | "executive";
export type JobTypeBucket = "full-time" | "part-time" | "contract" | "temporary" | "internship";

export function normalizeSeniority(value: string | null | undefined): SeniorityBucket | null {
  const v = (value || "").toLowerCase();
  if (!v) return null;
  if (/intern/.test(v)) return "internship";
  if (/entry|junior|graduate|jr/.test(v)) return "entry";
  if (/associate/.test(v)) return "associate";
  if (/mid|senior|sr|lead|staff|principal/.test(v)) return "mid-senior";
  if (/director|head/.test(v)) return "director";
  if (/exec|vp|vice|chief|c-level|cto|ceo/.test(v)) return "executive";
  return null;
}

export function normalizeJobType(value: string | null | undefined): JobTypeBucket | null {
  const v = (value || "").toLowerCase().replace(/[\s_]+/g, "-");
  if (!v) return null;
  if (/full/.test(v)) return "full-time";
  if (/part/.test(v)) return "part-time";
  if (/contract|freelance/.test(v)) return "contract";
  if (/temp/.test(v)) return "temporary";
  if (/intern/.test(v)) return "internship";
  return null;
}

const SENIORITY_LABELS: Record<SeniorityBucket, string> = {
  internship: "Internship",
  entry: "Entry level",
  associate: "Associate",
  "mid-senior": "Mid-Senior level",
  director: "Director",
  executive: "Executive",
};

// A model answers "medium", "empty" or "Livello medio" as well: only known
// levels are kept, all written the same way.
export function seniorityLabel(value: string | null | undefined): string | undefined {
  const bucket = normalizeSeniority(value);
  return bucket ? SENIORITY_LABELS[bucket] : undefined;
}
