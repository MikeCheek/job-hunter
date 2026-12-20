export function buildJobListingsPrompt(pageText: string, sourceUrl: string): string {
  return `You are an expert at reading company careers pages and identifying individual job postings listed on them.

## Source Page
URL: ${sourceUrl}

## Raw Page Text (with links preserved as [text](url))
${pageText}

## Your Task
Find every distinct job posting listed on this page. For each one, extract:
- The job title
- The company name (if the page doesn't repeat it per-listing, use the overall company this careers page belongs to — infer it from the page content or the URL's domain)
- The location, if stated (empty string if not)
- The URL that leads to that specific job's own detail page — this is critical. Use the actual link target for that listing, not the careers page's own URL repeated for every job. If a listing has no distinct URL of its own, don't include it.

Do not invent listings that aren't actually there. If this page doesn't look like a job listings page at all (e.g. it's a login wall, an error page, or unrelated content), return an empty listings array and say why in "notes".

## Output Format
Return only a single JSON object, no commentary, no markdown fences:

{
  "companyName": "<the company this page belongs to>",
  "listings": [
    {
      "title": "<job title>",
      "company": "<company name, or empty to use companyName above>",
      "location": "<location, or empty string>",
      "url": "<the specific URL for this job posting>"
    }
  ],
  "notes": ["<anything worth flagging, e.g. \\"page may require JavaScript to load listings\\">"]
}`
}
