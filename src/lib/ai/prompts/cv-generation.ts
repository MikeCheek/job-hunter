export function buildCvGenerationPrompt(job: any, profile: any, focus: string[]): string {
  return `You are an expert CV/resume writer. Generate tailored CV content for the following job application.

## Job Posting
- Title: ${job.title ?? "N/A"}
- Company: ${job.company ?? "N/A"}
- Description: ${job.description ?? "N/A"}
- Requirements: ${Array.isArray(job.requirements) ? job.requirements.join(", ") : job.requirements ?? "N/A"}

## Candidate Profile
- Name: ${profile.name ?? "N/A"}
- Email: ${profile.email ?? "N/A"}
- Phone: ${profile.phone ?? "N/A"}
- Location: ${profile.location ?? "N/A"}
- Skills: ${Array.isArray(profile.skills) ? profile.skills.join(", ") : "N/A"}
- Experience: ${JSON.stringify(profile.experience ?? [])}
- Education: ${JSON.stringify(profile.education ?? [])}
- Projects: ${JSON.stringify(profile.projects ?? [])}

## Focus Areas
Highlight and prioritize these areas in the CV: ${focus.length > 0 ? focus.join(", ") : "general fit"}

Generate a JSON object with the following structure:
{
  "summary": "<professional summary tailored to the job, 2-4 sentences>",
  "skills": [<ordered array of skills, most relevant to the job first>],
  "experience": [
    {
      "title": "<job title>",
      "company": "<company name>",
      "location": "<location>",
      "startDate": "<start date>",
      "endDate": "<end date or Present>",
      "description": "<bulleted list of achievements tailored to the job>"
    }
  ],
  "projects": [
    {
      "name": "<project name>",
      "description": "<description tailored to the job>",
      "technologies": [<array of technologies used>],
      "url": "<project URL if available>"
    }
  ],
  "education": [
    {
      "degree": "<degree>",
      "institution": "<institution name>",
      "location": "<location>",
      "graduationDate": "<graduation date>",
      "gpa": "<GPA if available>"
    }
  ]
}

Return ONLY the JSON object, no additional text.`
}

export function buildCvCustomizePrompt(baseLatex: string, job: any, profile: any): string {
  return `You are an expert CV/resume writer specializing in LaTeX formatting. Customize the following LaTeX CV content for the given job application.

## Job Posting
- Title: ${job.title ?? "N/A"}
- Company: ${job.company ?? "N/A"}
- Description: ${job.description ?? "N/A"}

## Candidate Profile
- Name: ${profile.name ?? "N/A"}
- Skills: ${Array.isArray(profile.skills) ? profile.skills.join(", ") : "N/A"}

## Base LaTeX CV
\`\`\`latex
${baseLatex}
\`\`\`

Customize the LaTeX CV to better match the job requirements:
1. Adjust the professional summary/objective to target this specific role
2. Reorder skills to prioritize those relevant to the job
3. Highlight the most relevant experience and achievements
4. Ensure all LaTeX formatting is valid and compiles correctly

Return ONLY the customized LaTeX code, wrapped in a \`\`\`latex code block.`
}
