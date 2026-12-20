export function buildProfileExtractionPrompt(cvText: string): string {
  return `Copy the information in this CV into a JSON object. This is data entry, not writing: the result must say exactly what the CV says.

## CV
${cvText}

## Rules
- Use only what is written in the CV. Never guess, infer, complete or improve anything. If something isn't in the CV, use "" (or null for numbers, [] for lists).
- Contacts: copy the phone number, email and links exactly as written. Don't add a country code. No phone number in the CV means "phone": "".
- Skills: only skills the CV names, with the CV's own words. Don't add related ones ("built REST APIs" doesn't mean Git, Docker or Databases).
- proficiency: only if the CV states a level for that skill (1 = basic, 3 = intermediate, 5 = expert). Otherwise null.
- Descriptions and achievements: copy the CV's sentences in the CV's language. You may join broken lines and fix spacing, nothing else. Never add a number.
- description is for the text about a role; achievements is for its bullet points. Don't repeat the same text in both.
- summary: copy the CV's own summary or profile section. If it has none, use "".
- Dates: YYYY-MM-DD if the day is given, YYYY-MM if the month is, else YYYY. For a job that is still going: "current": true and "endDate": "".
- One entry per job, degree, project and certification. Leave out none.

## Output
{
  "firstName": "",
  "lastName": "",
  "email": "",
  "phone": "",
  "location": "",
  "summary": "",
  "linkedinUrl": "",
  "githubUrl": "",
  "portfolioUrl": "",
  "skills": [{ "name": "", "category": "<Languages, Frameworks, Tools, Soft Skills, Domain Knowledge or Other>", "proficiency": null }],
  "experiences": [{ "company": "", "position": "", "location": "", "description": "", "startDate": "", "endDate": "", "current": false, "achievements": [""] }],
  "education": [{ "institution": "", "degree": "", "field": "", "startDate": "", "endDate": "", "gpa": null, "description": "" }],
  "projects": [{ "name": "", "description": "", "url": "", "technologies": [""], "highlights": [""] }],
  "certifications": [{ "name": "", "issuer": "", "date": "", "url": "" }]
}

Return only the JSON object.`
}
