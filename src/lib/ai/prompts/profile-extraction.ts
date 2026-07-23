export function buildProfileExtractionPrompt(cvText: string): string {
  return `You are an expert career advisor and CV parser. Parse the following CV text, extract ALL information, then IMPROVE and STRUCTURE it for use in a professional profile system.

## Raw CV Text
${cvText}

## Your Task
1. EXTRACT all information from the CV
2. IMPROVE descriptions to be more professional and impactful
3. NORMALIZE all dates, formats, and categories
4. INFER missing information where reasonable (e.g. infer skills from experience descriptions)
5. GENERATE a professional summary if one doesn't exist in the CV
6. CATEGORIZE every skill into one of: Languages, Frameworks, Tools, Soft Skills, Domain Knowledge, Other
7. ESTIMATE proficiency levels (1-5) based on context clues (years of experience, depth of usage, explicit mentions)

## Output Format
Return a single JSON object:

{
  "firstName": "<first name>",
  "lastName": "<last name>",
  "email": "<email address>",
  "phone": "<phone with country code>",
  "location": "<city, country>",
  "summary": "<2-3 sentence professional summary. Write one if not present in CV — base it on experience and skills>",
  "linkedinUrl": "<full URL or empty string>",
  "githubUrl": "<full URL or empty string>",
  "portfolioUrl": "<full URL or empty string>",
  "skills": [
    { "name": "<skill>", "category": "<one of: Languages, Frameworks, Tools, Soft Skills, Domain Knowledge, Other>", "proficiency": <1-5> }
  ],
  "experiences": [
    {
      "company": "<company>",
      "position": "<job title>",
      "location": "<location>",
      "description": "<1-2 sentence role description, enhanced to be more impactful>",
      "startDate": "<YYYY-MM-DD>",
      "endDate": "<YYYY-MM-DD or empty if current>",
      "current": <boolean>,
      "achievements": ["<enhanced bullet point: start with action verb, include metrics if possible>"]
    }
  ],
  "education": [
    {
      "institution": "<school>",
      "degree": "<degree type>",
      "field": "<field of study>",
      "startDate": "<YYYY-MM-DD or YYYY>",
      "endDate": "<YYYY-MM-DD or YYYY>",
      "gpa": <number or null>,
      "description": "<any additional details>"
    }
  ],
  "projects": [
    {
      "name": "<project name>",
      "description": "<enhanced 1-2 sentence description>",
      "url": "<URL or empty string>",
      "technologies": ["<tech used>"],
      "highlights": ["<notable feature or achievement>"]
    }
  ],
  "certifications": [
    {
      "name": "<certification>",
      "issuer": "<organization>",
      "date": "<YYYY-MM-DD or YYYY>",
      "url": "<URL or empty string>"
    }
  ]
}

## Rules
- For dates: use YYYY-MM-DD when full date is known, YYYY when only year is known
- For proficiency: 1=Basic, 2=Elementary, 3=Intermediate, 4=Advanced, 5=Expert. Infer from context
- For achievements: always start with strong action verbs (Built, Led, Reduced, Increased, Implemented, Designed, etc.)
- For skills: extract BOTH explicit mentions AND implicit skills (e.g. "built REST APIs" implies REST, API Design)
- For summary: write in first person, highlight top skills and years of experience if inferable
- Use empty string for missing URLs, null for missing numbers
- For current roles: set current=true and endDate=""
- Flatten nested education (BSc MSc etc. into separate entries if both exist)

Return ONLY valid JSON, no markdown fences.`;
}
