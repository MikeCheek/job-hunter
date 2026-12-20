import type { FullProfile } from "@/types"
import { formatProfileForPrompt } from "./profile-context"

export function buildBatchJobAnalysisPrompt(
  jobs: Array<{ id: string; title: string; company: string; description: string; requirements: string[] }>,
  profile: FullProfile
): string {
  const jobsBlock = jobs
    .map(
      (job, i) => `### Job ${i + 1} (jobId: "${job.id}")
Title: ${job.title}
Company: ${job.company}
Requirements: ${job.requirements.join("; ") || "N/A"}
Description: ${job.description.slice(0, 3000)}`
    )
    .join("\n\n")

  return `You are an expert career advisor. Analyze how well EACH of the following ${jobs.length} jobs matches the candidate profile below. Treat each job independently — do not let one job's analysis influence another's. Some postings are not in English: judge them on what they say, and always answer in English.

## Candidate Profile
${formatProfileForPrompt(profile)}

## Jobs
${jobsBlock}

## Output Format
Return only a single JSON object with a "results" array — exactly one entry per job above, each carrying the EXACT "jobId" string given for that job so results can be matched back correctly. No commentary, no markdown fences:

{
  "results": [
    {
      "jobId": "<the exact jobId given above for this job>",
      "matchScore": <number 0-100>,
      "skillMatch": ["<matching skills>"],
      "skillGap": ["<missing skills this job wants>"],
      "experienceMatch": <boolean>,
      "educationMatch": <boolean>,
      "summary": "<2-3 sentence summary>",
      "recommendation": "<one of: Strong Fit, Good Fit, Moderate Fit, Weak Fit, Poor Fit>",
      "suggestedCvFocus": ["<topics to highlight>"],
      "salaryEstimate": "<estimate if inferable, else empty string>"
    }
  ]
}`
}
