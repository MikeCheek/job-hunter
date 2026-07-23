export function buildJobAnalysisPrompt(job: any, profile: any): string {
  return `You are an expert career advisor and job matching specialist. Analyze the fit between the following job posting and candidate profile.

## Job Posting
- Title: ${job.title ?? "N/A"}
- Company: ${job.company ?? "N/A"}
- Location: ${job.location ?? "N/A"}
- Description: ${job.description ?? "N/A"}
- Requirements: ${Array.isArray(job.requirements) ? job.requirements.join(", ") : job.requirements ?? "N/A"}

## Candidate Profile
- Name: ${profile.name ?? "N/A"}
- Skills: ${Array.isArray(profile.skills) ? profile.skills.join(", ") : "N/A"}
- Experience: ${Array.isArray(profile.experience) ? JSON.stringify(profile.experience) : "N/A"}
- Education: ${Array.isArray(profile.education) ? JSON.stringify(profile.education) : "N/A"}
- Projects: ${Array.isArray(profile.projects) ? JSON.stringify(profile.projects) : "N/A"}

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
