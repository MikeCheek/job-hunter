import { LatexCompiler } from "./compiler";
import { TemplateService, type CvTemplateData, type CoverLetterTemplateData } from "./templates";
import * as fs from "fs";
import * as path from "path";

const DEFAULT_CV_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Include at most 3 of the most relevant projects",
  "Always include education and work experience sections",
  "Highlight experience and skills tailored to the specific position being applied for",
  "List skills most relevant to the position first, then other skills",
  "Include a brief mention of soft skills and personal interests",
];

const DEFAULT_COVER_LETTER_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Tailor the tone and content to the specific position and company",
  "Reference specific, genuine connections between the candidate's background and the role — avoid generic phrasing",
];

function formatYear(date: any): string {
  if (!date) return "";
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "" : String(d.getFullYear());
}

// Any raw text interpolated directly into LaTeX (names, bios, project
// descriptions, etc. straight from the database) has to be escaped —
// otherwise characters like _, &, %, #, ~, ^ are interpreted as LaTeX
// syntax and break compilation. This is NOT applied to AI-generated
// content, since the AI is asked to return complete LaTeX strings that
// legitimately contain real commands (\textbf{}, \begin{itemize}, etc.) —
// blanket-escaping those would corrupt intentional markup. It IS safe to
// always strip emoji/symbol unicode though, since pdfLaTeX's base fonts
// can't render those in either case.
function escapeLatex(input: any): string {
  const str = String(input ?? "");
  return str
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([&%$#_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu, "");
}

function stripUnrenderableUnicode(input: any): string {
  return String(input ?? "").replace(
    /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu,
    ""
  );
}

export class CvBuilder {
  private compiler: LatexCompiler;
  private templateService: TemplateService;

  constructor() {
    this.compiler = new LatexCompiler();
    this.templateService = new TemplateService();
  }

  private buildPhotoInclude(profilePictureUrl: string): string {
    if (!profilePictureUrl) return "";
    // The physical file always lives at public/uploads/<filename> — only
    // the URL used to serve it over HTTP has changed over time (from a
    // raw /uploads/ path Next's static handler can't serve for
    // runtime-written files, to /api/uploads/<filename>). Extract just the
    // filename so this resolves correctly regardless of which format is
    // stored in the database.
    const filename = profilePictureUrl.split("/").pop() || "";
    if (!filename) return "";
    const absPath = path.join(process.cwd(), "public", "uploads", filename);
    if (!fs.existsSync(absPath)) return "";
    const escapedPath = absPath.replace(/\\/g, "/");
    return `\\raisebox{-0.5\\height}{\\includegraphics[width=1.8cm,height=1.8cm,keepaspectratio]{${escapedPath}}}`;
  }

  private getTemplate(templateId: string, type: "cv" | "cover"): CvTemplateData | CoverLetterTemplateData {
    if (type === "cv") {
      const templates = this.templateService.getDefaultCvTemplates();
      const template = templates.find((t) => t.id === templateId);
      if (!template) throw new Error(`CV template not found: ${templateId}`);
      return template;
    }
    const templates = this.templateService.getDefaultCoverLetterTemplates();
    const template = templates.find((t) => t.id === templateId);
    if (!template) throw new Error(`Cover letter template not found: ${templateId}`);
    return template;
  }

  private async generateCvContent(job: any, profile: any, aiService: any, rules?: string[]): Promise<Record<string, string>> {
    const effectiveRules = rules && rules.length > 0 ? rules : DEFAULT_CV_RULES;
    const prompt = `Generate LaTeX content for a CV tailored to this specific job.

Job Title: ${job.title || "N/A"}
Company: ${job.company || "N/A"}
Job Description: ${job.description || "N/A"}
${Array.isArray(job.requirements) && job.requirements.length > 0 ? `Job Requirements: ${job.requirements.join("; ")}` : ""}

Candidate Profile:
Name: ${profile.name || ""}
Email: ${profile.email || ""}
Phone: ${profile.phone || ""}
Location: ${profile.location || ""}
Existing Summary: ${profile.summary || "(none written yet)"}
Skills: ${Array.isArray(profile.skills) ? profile.skills.map((s: any) => s.name || s).join(", ") : ""}
Experience: ${Array.isArray(profile.experiences) ? profile.experiences.map((e: any) => `${e.position || ""} at ${e.company || ""} (${e.startDate || ""} - ${e.current ? "Present" : e.endDate || ""}): ${e.description || "no description given"}`).join("\n") : ""}
Education: ${Array.isArray(profile.education) ? profile.education.map((e: any) => `${e.degree || ""} from ${e.institution || ""} (${formatYear(e.endDate)})`).join("; ") : ""}
Projects: ${Array.isArray(profile.projects) ? profile.projects.map((p: any) => `${p.name || ""}: ${p.description || "no description given"}`).join("\n") : ""}
Certifications: ${Array.isArray(profile.certifications) ? profile.certifications.map((c: any) => c.name || "").join(", ") : ""}

## Rules you MUST follow
These are non-negotiable constraints on the CV's content and structure, configured by the candidate:
${effectiveRules.map((r) => `- ${r}`).join("\n")}

## Your task
This is not a mail-merge exercise — do not just reformat the profile data as-is. Actually read the job
description and connect it to this specific candidate's specific background:
- CANDIDATE_SUMMARY: write 2-4 sentences that name concrete overlaps between what THIS job needs and
  what THIS candidate has actually done (specific technologies, domains, or achievements from their
  experience/projects above that matter for this role) — not generic phrases like "results-driven
  professional" or "passionate about technology" that could apply to any candidate for any job.
- CANDIDATE_EXPERIENCE: for each role, prioritize and phrase the achievements that are most relevant
  to what this job is asking for, using the candidate's own description as ground truth (don't invent
  facts not present in it). Lead with strong action verbs and be specific rather than generic.
- CANDIDATE_PROJECTS: briefly explain why each included project is relevant to this job, not just what
  the project does in isolation — connect its technologies or problem domain to the job's requirements
  where a real connection exists. Don't force a connection that isn't there.
- Only include projects/experience that are genuinely relevant to this job if the candidate has more
  than fits well on a CV — prioritize relevance over completeness.
- Follow the rules listed above strictly — they take precedence over any of the guidance in this section
  if the two ever conflict (e.g. if a rule caps the number of projects, that cap wins).

Return a JSON object with these keys: CANDIDATE_NAME, CANDIDATE_EMAIL, CANDIDATE_PHONE, CANDIDATE_LOCATION, CANDIDATE_SKILLS, CANDIDATE_SUMMARY, CANDIDATE_EXPERIENCE, CANDIDATE_EDUCATION, CANDIDATE_PROJECTS, CANDIDATE_CERTIFICATIONS, CANDIDATE_LINKEDIN, CANDIDATE_GITHUB.
Each value should be a complete LaTeX string. You MUST escape every LaTeX special character in any raw text you include: & as \\&, % as \\%, # as \\#, _ as \\_, $ as \\$, { as \\{, } as \\}. This is critical — unescaped special characters (e.g. a project named "my_project" or a bio containing "AI & ML") will break compilation. Do not include emoji or other non-Latin symbol characters.
For skills, experience, education, and projects use itemize environments.
For certifications use an itemize environment or "N/A" if none.

Return ONLY valid JSON, no markdown fences.`;

    let result: string
    try {
      result = await aiService.generate(prompt);
    } catch {
      return this.buildFallbackContent(profile);
    }
    try {
      const cleaned = result.replace(/```json\n?|\n?```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      // The AI is instructed to escape LaTeX special characters itself
      // (since its output legitimately contains real LaTeX commands that
      // must NOT be escaped), but smaller/free-tier models don't always
      // comply. Emoji/symbol unicode is unambiguously never valid LaTeX
      // syntax though, so stripping it is always safe as a backstop.
      for (const key of Object.keys(parsed)) {
        if (typeof parsed[key] === "string") {
          parsed[key] = stripUnrenderableUnicode(parsed[key]);
        }
      }
      return parsed;
    } catch {
      return this.buildFallbackContent(profile);
    }
  }

  private async generateCoverContent(job: any, profile: any, aiService: any, rules?: string[]): Promise<Record<string, string>> {
    const effectiveRules = rules && rules.length > 0 ? rules : DEFAULT_COVER_LETTER_RULES;
    const prompt = `Generate LaTeX content for a cover letter tailored to this specific job.

Job Title: ${job.title || "N/A"}
Company: ${job.company || "N/A"}
Job Description: ${job.description || "N/A"}
${Array.isArray(job.requirements) && job.requirements.length > 0 ? `Job Requirements: ${job.requirements.join("; ")}` : ""}

Candidate Name: ${profile.name || ""}
Candidate Email: ${profile.email || ""}
Candidate Phone: ${profile.phone || ""}
Candidate Location: ${profile.location || ""}
Candidate Summary: ${profile.summary || ""}
Skills: ${Array.isArray(profile.skills) ? profile.skills.map((s: any) => s.name || s).join(", ") : ""}
Experience: ${Array.isArray(profile.experiences) ? profile.experiences.map((e: any) => `${e.position || ""} at ${e.company || ""}: ${e.description || "no description given"}`).join("\n") : ""}
Projects: ${Array.isArray(profile.projects) ? profile.projects.map((p: any) => `${p.name || ""}: ${p.description || "no description given"}`).join("\n") : ""}

## Rules you MUST follow
These are non-negotiable constraints on the cover letter's content and structure, configured by the candidate:
${effectiveRules.map((r) => `- ${r}`).join("\n")}

## Your task
Write a genuine, specific cover letter — not a template with the blanks filled in. Read the job
description and this candidate's actual background, then:
- Reference concrete things from THIS job posting (the role's actual responsibilities, the company's
  actual focus if mentioned) rather than generic phrases like "I am excited about this opportunity."
- Pick 1-2 specific experiences or projects from the candidate's background that most directly connect
  to what this job needs, and explain the connection concretely — don't just list their whole resume
  again in prose form.
- Only claim things the candidate's actual data supports. Don't invent achievements or skills not
  present above.
- Keep the tone professional but let it sound like a real person wrote it, not a template.
- Follow the rules listed above strictly — they take precedence over any of the guidance in this section
  if the two ever conflict.

Return a JSON object with keys: CANDIDATE_NAME, CANDIDATE_EMAIL, CANDIDATE_PHONE, CANDIDATE_LOCATION, CANDIDATE_OPENING_PARAGRAPH, CANDIDATE_BODY_PARAGRAPH_1, CANDIDATE_BODY_PARAGRAPH_2, CANDIDATE_CLOSING_PARAGRAPH.
Each paragraph value should be a complete LaTeX paragraph. You MUST escape every LaTeX special character in any raw text you include: & as \\&, % as \\%, # as \\#, _ as \\_, $ as \\$, { as \\{, } as \\}. This is critical — unescaped special characters will break compilation. Do not include emoji or other non-Latin symbol characters.
Return ONLY valid JSON, no markdown fences.`;

    let result: string
    try {
      result = await aiService.generate(prompt);
    } catch {
      return this.buildFallbackCoverContent(profile, job);
    }
    try {
      const cleaned = result.replace(/```json\n?|\n?```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      for (const key of Object.keys(parsed)) {
        if (typeof parsed[key] === "string") {
          parsed[key] = stripUnrenderableUnicode(parsed[key]);
        }
      }
      return parsed;
    } catch {
      return this.buildFallbackCoverContent(profile, job);
    }
  }

  buildFallbackContent(profile: any): Record<string, string> {
    const name = escapeLatex(profile.name) || "Candidate";
    const skills = Array.isArray(profile.skills) && profile.skills.length > 0
      ? profile.skills.map((s: any) => `\\item ${escapeLatex(s.name || s)}`).join("\n")
      : "\\item N/A";
    const experience = Array.isArray(profile.experiences) && profile.experiences.length > 0
      ? profile.experiences
          .map(
            (e: any) =>
              `\\item \\textbf{${escapeLatex(e.position)}} -- ${escapeLatex(e.company)} \\\\ ${escapeLatex(e.startDate)} -- ${e.current ? "Present" : escapeLatex(e.endDate)} \\\\ ${escapeLatex(e.description)}`
          )
          .join("\n")
      : "\\item N/A";
    const education = Array.isArray(profile.education) && profile.education.length > 0
      ? profile.education.map((e: any) => `\\item \\textbf{${escapeLatex(e.degree)}} -- ${escapeLatex(e.institution)} (${formatYear(e.endDate)})`).join("\n")
      : "\\item N/A";
    const projects = Array.isArray(profile.projects) && profile.projects.length > 0
      ? profile.projects.map((p: any) => `\\item \\textbf{${escapeLatex(p.name)}} -- ${escapeLatex(p.description)}`).join("\n")
      : "\\item N/A";
    const certifications = Array.isArray(profile.certifications) && profile.certifications.length > 0
      ? profile.certifications.map((c: any) => `\\item ${escapeLatex(c.name)}${c.issuer ? ` -- ${escapeLatex(c.issuer)}` : ""}`).join("\n")
      : "\\item N/A";

    return {
      CANDIDATE_NAME: name,
      CANDIDATE_EMAIL: escapeLatex(profile.email),
      CANDIDATE_PHONE: escapeLatex(profile.phone),
      CANDIDATE_LOCATION: escapeLatex(profile.location),
      CANDIDATE_SKILLS: `\\begin{itemize}[leftmargin=*]\n${skills}\n\\end{itemize}`,
      CANDIDATE_SUMMARY: escapeLatex(profile.summary),
      CANDIDATE_EXPERIENCE: `\\begin{itemize}[leftmargin=*]\n${experience}\n\\end{itemize}`,
      CANDIDATE_EDUCATION: `\\begin{itemize}[leftmargin=*]\n${education}\n\\end{itemize}`,
      CANDIDATE_PROJECTS: `\\begin{itemize}[leftmargin=*]\n${projects}\n\\end{itemize}`,
      CANDIDATE_CERTIFICATIONS: `\\begin{itemize}[leftmargin=*]\n${certifications}\n\\end{itemize}`,
      CANDIDATE_LINKEDIN: escapeLatex(profile.linkedInUrl),
      CANDIDATE_GITHUB: escapeLatex(profile.githubUsername),
    };
  }

  buildFallbackCoverContent(profile: any, job: any): Record<string, string> {
    const name = escapeLatex(profile.name) || "Candidate";
    const jobTitle = escapeLatex(job.title) || "open position";
    const company = escapeLatex(job.company) || "your company";
    const summary = escapeLatex(profile.summary) || "the relevant field";
    const skillsList = Array.isArray(profile.skills) && profile.skills.length > 0
      ? profile.skills.slice(0, 5).map((s: any) => escapeLatex(s.name || s)).join(", ")
      : "various technologies";

    return {
      CANDIDATE_NAME: name,
      CANDIDATE_EMAIL: escapeLatex(profile.email),
      CANDIDATE_PHONE: escapeLatex(profile.phone),
      CANDIDATE_LOCATION: escapeLatex(profile.location),
      CANDIDATE_OPENING_PARAGRAPH: `I am writing to express my strong interest in the ${jobTitle} at ${company}. With my background in ${summary}, I am confident I would be a valuable addition to your team.`,
      CANDIDATE_BODY_PARAGRAPH_1: `My experience includes working with ${skillsList}, which directly aligns with the requirements of this role. I am passionate about delivering high-quality work and collaborating with talented teams.`,
      CANDIDATE_BODY_PARAGRAPH_2: `I am particularly drawn to ${company} because of its mission and impact in the industry. I believe my skills and enthusiasm make me a strong candidate for this position.`,
      CANDIDATE_CLOSING_PARAGRAPH: `Thank you for considering my application. I would welcome the opportunity to discuss how my experience and skills can contribute to ${company}. I look forward to hearing from you.`,
    };
  }

  replacePlaceholders(template: string, content: Record<string, string>): string {
    let result = template;
    for (const [key, value] of Object.entries(content)) {
      result = result.replace(new RegExp(`\\\\${key}`, "g"), value);
    }
    return result;
  }

  async buildCv(job: any, profile: any, templateId: string, aiService: any, rules?: string[], compile = true): Promise<{ latex: string; pdf: Buffer | null }> {
    const template = this.getTemplate(templateId, "cv") as CvTemplateData;
    const content = await this.generateCvContent(job, profile, aiService, rules);

    const photoInclude = this.buildPhotoInclude(profile.profilePictureUrl || "");
    content.CANDIDATE_PHOTO = photoInclude;

    let latex = this.replacePlaceholders(template.latexCode, content);

    if (photoInclude && !latex.includes("graphicx")) {
      latex = latex.replace("\\begin{document}", "\\usepackage{graphicx}\n\\begin{document}");
    }

    if (!compile) return { latex, pdf: null };

    const pdf = await this.compiler.compile(latex);
    return { latex, pdf };
  }

  async buildCoverLetter(job: any, profile: any, templateId: string, aiService: any, rules?: string[], compile = true): Promise<{ latex: string; pdf: Buffer | null }> {
    const template = this.getTemplate(templateId, "cover") as CoverLetterTemplateData;
    const content = await this.generateCoverContent(job, profile, aiService, rules);
    const latex = this.replacePlaceholders(template.latexCode, content);

    if (!compile) return { latex, pdf: null };

    const pdf = await this.compiler.compile(latex);
    return { latex, pdf };
  }
}
