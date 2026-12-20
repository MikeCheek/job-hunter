export function buildJobExtractionPrompt(pageText: string, originalKnown = false): string {
  return `You are an expert at reading job postings. The text below was scraped from a job posting web page and is likely full of unrelated noise mixed in with the actual posting: cookie consent banners, repeated "sign in" / "join now" login prompts, site navigation, and — importantly — a "Similar jobs" or "People also viewed" section listing OTHER, unrelated job postings from OTHER companies further down the page.

## Raw Page Text
${pageText}

## Your Task
Extract details for ONLY the single, primary job posting this page is actually about — normally the first job title/company you encounter, near the top of the text, often repeated once more right after it. Do NOT pull information from the "Similar jobs" / "People also viewed" section or any other listing further down — those are different jobs at different companies, not this one.

If the job posting's main text (title, description, requirements, responsibilities) is NOT in English,
translate it to English for the fields below, and additionally:
- Set "originalLanguage" to the name of the language it was actually written in (e.g. "German", "French", "Japanese") — in English, not the language's own name for itself.
${
    originalKnown
      ? '- Leave "originalDescription" empty: the original text is already saved.'
      : '- Set "originalDescription" to the untranslated, original-language version of the description (not translated) — so the original can still be shown on request.'
  }
If the posting is already in English, leave "originalLanguage" and "originalDescription" as empty strings — don't fill them in just because the page has some non-English UI chrome (nav, footer, etc.) around an English posting; base this only on the language of the actual posting content.

Extract into a single JSON object. If a field genuinely isn't present in the text, use an empty string ("") for strings, an empty array ([]) for lists, null for numbers, and false for booleans — never invent information that isn't there.

## Output Format
Return only a single JSON object, no commentary, no markdown fences:

{
  "title": "<job title, translated to English if the posting wasn't in English>",
  "company": "<company name>",
  "location": "<city/region, or empty if not stated>",
  "description": "<the main job description/overview — the real narrative content (role summary, responsibilities, qualifications), cleaned of all navigation/banner/login noise, translated to English in full, not summarized, if the posting wasn't in English>",
  "requirements": ["<requirement 1>", "<requirement 2>", ...],
  "responsibilities": ["<responsibility 1>", "<responsibility 2>", ...],
  "salaryMin": <the number exactly as stated for the stated period, written out in full (50k = 50000), or null — never convert hourly or monthly pay to yearly>,
  "salaryMax": <number or null>,
  "currency": "<e.g. USD, EUR, or empty if not stated>",
  "salaryPeriod": "<one of: hour, day, month, year — empty if no salary is stated>",
  "jobType": "<one of: full-time, part-time, contract, internship — best guess, empty if unclear>",
  "seniorityLevel": "<e.g. Entry level, Associate, Mid-Senior level, Director, Executive — use the posting's own wording if it states one, empty if not stated>",
  "remote": <true only if the job can be done fully remotely; false if it is hybrid, on-site, says remote work is not possible, or does not say>,
  "originalLanguage": "<the language the posting was actually written in, in English, e.g. 'German' — empty string if it was already in English>",
  "originalDescription": "${originalKnown ? "" : "<the untranslated original-language description — empty string if the posting was already in English>"}"
}`
}
