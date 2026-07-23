export function buildCoverLetterPrompt(job: any, profile: any): string {
  return `You are an expert cover letter writer. Generate a compelling cover letter for the following job application.

## Job Posting
- Title: ${job.title ?? "N/A"}
- Company: ${job.company ?? "N/A"}
- Location: ${job.location ?? "N/A"}
- Description: ${job.description ?? "N/A"}

## Candidate Profile
- Name: ${profile.name ?? "N/A"}
- Email: ${profile.email ?? "N/A"}
- Skills: ${Array.isArray(profile.skills) ? profile.skills.join(", ") : "N/A"}
- Experience: ${JSON.stringify(profile.experience ?? [])}
- Projects: ${JSON.stringify(profile.projects ?? [])}

Generate a JSON object with the following structure:
{
  "greeting": "<professional greeting, e.g. Dear Hiring Manager,>",
  "opening": "<opening paragraph that grabs attention and states the position you're applying for>",
  "body": "<1-2 paragraphs highlighting relevant experience, skills, and achievements that match the job requirements>",
  "closing": "<closing paragraph with call to action and thank you>",
  "signature": "<professional sign-off with candidate name>"
}

The cover letter should:
- Be personalized to the specific company and role
- Highlight the most relevant skills and experiences
- Show enthusiasm for the position
- Be professional but engaging
- Be concise (300-400 words total)

Return ONLY the JSON object, no additional text.`
}
