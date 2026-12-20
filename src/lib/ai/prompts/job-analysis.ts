import type { FullProfile, JobForPrompt } from "@/types"
import { formatProfileForPrompt } from "./profile-context"

export function buildJobAnalysisPrompt(job: JobForPrompt, profile: FullProfile): string {
  return `You are an expert career advisor and job matching specialist. Analyze the fit between the following job posting and candidate profile.

## Job Posting
- Title: ${job.title ?? "N/A"}
- Company: ${job.company ?? "N/A"}
- Location: ${job.location ?? "N/A"}
- Description: ${(job.description || "N/A").slice(0, 6000)}
- Requirements: ${job.requirements && job.requirements.length > 0 ? job.requirements.join(", ") : "N/A"}

## Candidate Profile
${formatProfileForPrompt(profile)}

The posting may not be in English: judge it on what it says, and answer in English.

Analyze the match and return a JSON object with the following structure:
{
  "matchScore": <number 0-100>,
  "skillMatch": [<array of skills from profile that match job requirements>],
  "skillGap": [<array of skills required by job but missing from profile>],
  "experienceMatch": <boolean>,
  "educationMatch": <boolean>,
  "summary": "<2-3 sentence summary of the match>",
  "recommendation": "<one of: Strong Fit, Good Fit, Moderate Fit, Weak Fit, Poor Fit>",
  "suggestedCvFocus": [<array of topics/skills to highlight in CV>],
  "salaryEstimate": "<estimated salary range if inferable, otherwise empty string>"
}

Return ONLY the JSON object, no additional text.`
}
