import type { FullProfile } from "@/types"
import { formatProfileForPrompt } from "./profile-context"

export function buildJobEnrichAndAnalyzePrompt(pageText: string, profile: FullProfile, originalKnown = false): string {
  return `You are an expert career advisor who also reads and cleans up raw scraped job postings. You will do TWO things in one pass: (1) extract and clean the job posting details, and (2) analyze how well it matches the candidate profile below. Do both — don't skip the analysis fields.

## Raw Page Text
The text below was scraped from a job posting web page and is likely full of unrelated noise mixed in with the actual posting: cookie consent banners, repeated "sign in" / "join now" login prompts, site navigation, and — importantly — a "Similar jobs" or "People also viewed" section listing OTHER, unrelated job postings from OTHER companies further down the page.

${pageText}

## Candidate Profile
${formatProfileForPrompt(profile)}

## Part 1 — Extraction
Extract details for ONLY the single, primary job posting this page is actually about — normally the first job title/company you encounter, near the top of the text, often repeated once more right after it. Do NOT pull information from the "Similar jobs" / "People also viewed" section or any other listing further down — those are different jobs at different companies, not this one.

If the job posting's main text is NOT in English, translate it to English for the fields below, and additionally set "originalLanguage" (the language's name, in English, e.g. "German")${
    originalKnown ? '. Leave "originalDescription" empty: the original text is already saved.' : ' and "originalDescription" (the untranslated original).'
  } If already in English, leave both as empty strings.

If a field genuinely isn't present in the text, use an empty string, empty array, null, or false as appropriate — never invent information that isn't there.

## Part 2 — Match Analysis
Using the job details you just extracted (not the raw noisy text) and the candidate profile above, analyze the fit: which of the candidate's actual skills match, what's missing, whether their experience/education level is a reasonable match, and an overall recommendation.

## Output Format
Return only a single JSON object, no commentary, no markdown fences:

{
  "title": "<job title, translated to English if the posting wasn't in English>",
  "company": "<company name>",
  "location": "<city/region, or empty if not stated>",
  "description": "<the main job description/overview, cleaned of all navigation/banner/login noise, translated to English in full, not summarized, if needed>",
  "requirements": ["<requirement 1>", ...],
  "responsibilities": ["<responsibility 1>", ...],
  "salaryMin": <the number exactly as stated for the stated period, written out in full (50k = 50000), or null — never convert hourly or monthly pay to yearly>,
  "salaryMax": <number or null>,
  "currency": "<e.g. USD, EUR, or empty if not stated>",
  "salaryPeriod": "<one of: hour, day, month, year — empty if no salary is stated>",
  "jobType": "<one of: full-time, part-time, contract, internship — empty if unclear>",
  "seniorityLevel": "<e.g. Entry level, Mid-Senior level, Director — use the posting's own wording if stated, empty if not>",
  "remote": <true only if the job can be done fully remotely; false if it is hybrid, on-site, says remote work is not possible, or does not say>,
  "originalLanguage": "<language the posting was actually written in, in English — empty string if already English>",
  "originalDescription": "${originalKnown ? "" : "<untranslated original-language description — empty string if already English>"}",
  "matchScore": <number 0-100>,
  "skillMatch": ["<skills from the profile that match this job>"],
  "skillGap": ["<skills this job wants but the profile doesn't show>"],
  "experienceMatch": <boolean>,
  "educationMatch": <boolean>,
  "summary": "<2-3 sentence summary of the match>",
  "recommendation": "<one of: Strong Fit, Good Fit, Moderate Fit, Weak Fit, Poor Fit>",
  "suggestedCvFocus": ["<topics/skills to highlight in a CV for this job>"],
  "salaryEstimate": "<estimated salary range if inferable, otherwise empty string>"
}`
}
