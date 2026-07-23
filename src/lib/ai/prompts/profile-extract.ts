export function buildGitHubExtractPrompt(repos: any[]): string {
  return `You are an expert at analyzing GitHub repositories and extracting project information for professional profiles.

## GitHub Repositories
${JSON.stringify(repos, null, 2)}

Analyze these repositories and extract project information suitable for a professional CV/profile. For each significant project, extract:
1. Project name
2. Description (what the project does, not just the repo description)
3. Technologies used (programming languages, frameworks, tools)
4. Your role/contribution (inferred from commits, README, etc.)
5. Key achievements or features

Focus on projects that demonstrate:
- Technical complexity
- Real-world problem solving
- Use of relevant technologies
- Active development (recent commits)

Return a JSON array of project objects:
[
  {
    "name": "<project name>",
    "description": "<1-2 sentence description of what the project does>",
    "technologies": [<array of technologies used>],
    "url": "<repository URL>",
    "highlights": [<array of key achievements/features>]
  }
]

Return ONLY the JSON array, no additional text.`
}

export function buildKaggleExtractPrompt(data: any): string {
  return `You are an expert at analyzing Kaggle competition data and notebook information for professional profiles.

## Kaggle Data
${JSON.stringify(data, null, 2)}

Analyze this Kaggle data and extract project/achievement information suitable for a professional CV/profile. Extract:
1. Competition name and description
2. Your ranking/score (if available)
3. Techniques and algorithms used
4. Key insights or novel approaches
5. Datasets worked with

Focus on demonstrating:
- Data science and machine learning expertise
- Analytical thinking
- Results-oriented work
- Use of industry-standard tools

Return a JSON array of project/achievement objects:
[
  {
    "name": "<competition or project name>",
    "description": "<description of the problem and your approach>",
    "technologies": [<array of tools, libraries, algorithms used>],
    "achievement": "<ranking, score, or notable result>",
    "highlights": [<array of key technical achievements>]
  }
]

Return ONLY the JSON array, no additional text.`
}
