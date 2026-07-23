export function buildSummaryPrompt(profile: any): string {
  return `You are an expert professional profile writer. Generate a compelling professional summary based on the following candidate profile.

## Candidate Profile
- Name: ${profile.name ?? "N/A"}
- Title/Role: ${profile.title ?? "N/A"}
- Skills: ${Array.isArray(profile.skills) ? profile.skills.join(", ") : "N/A"}
- Experience: ${JSON.stringify(profile.experience ?? [])}
- Education: ${JSON.stringify(profile.education ?? [])}
- Projects: ${JSON.stringify(profile.projects ?? [])}

Generate a professional summary that:
1. Is 3-4 sentences long
2. Highlights years of experience and core expertise
3. Mentions key technical skills
4. Showcases notable achievements
5. Conveys career goals or value proposition
6. Uses active voice and strong action verbs

The summary should be suitable for:
- A CV/resume header
- A LinkedIn profile
- A portfolio website

Return ONLY the summary text as a plain string, no JSON wrapping, no additional formatting.`
}
