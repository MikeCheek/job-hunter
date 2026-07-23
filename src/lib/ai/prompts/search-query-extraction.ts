export function buildSearchQueryPrompt(prompt: string): string {
  return `You are an expert at translating a person's description of the job they want into search parameters suitable for querying job boards like LinkedIn and Indeed.

## What they're looking for
${prompt}

## Your Task
Extract 1-3 distinct search keyword phrases that would actually work well as job board search queries — the kind of short phrase someone would type into a job board's search box (e.g. "Senior Backend Engineer", "React Developer"), not a copy of their whole description. If they mention multiple distinct role types they'd consider, include a keyword phrase for each (up to 3). If they only describe one type of role, just return one phrase.

Also extract any locations, seniority level, job type, and remote preference they mentioned. Leave a field empty/false if they didn't say anything about it — don't guess.

## Output Format
Return only a single JSON object, no commentary, no markdown fences:

{
  "keywords": ["<search phrase 1>", "<search phrase 2>", ...],
  "locations": ["<city/region 1>", ...],
  "seniorityLevel": "<e.g. Entry level, Mid-Senior level, Director — empty if not mentioned>",
  "jobType": "<one of: full-time, part-time, contract, internship — empty if not mentioned>",
  "remote": <true only if they explicitly said they want remote work, otherwise false>
}`
}
