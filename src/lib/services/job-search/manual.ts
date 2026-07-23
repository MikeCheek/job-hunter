import type { JobSearchResult } from "./index";

export class ManualJobService {
  async parseJobDescription(description: string): Promise<JobSearchResult> {
    const lines = description.split("\n").map((l) => l.trim()).filter(Boolean);
    const title = this.extractTitle(lines);
    const company = this.extractCompany(lines);
    const location = this.extractLocation(description);
    const requirements = this.extractRequirements(description);
    const responsibilities = this.extractResponsibilities(description);
    const salary = this.extractSalary(description);

    const structuredDescription = [
      requirements.length > 0 ? `Requirements:\n${requirements.map((r) => `- ${r}`).join("\n")}` : null,
      responsibilities.length > 0 ? `Responsibilities:\n${responsibilities.map((r) => `- ${r}`).join("\n")}` : null,
      salary ? `Salary: ${salary}` : null,
    ]
      .filter(Boolean)
      .join("\n\n");

    return {
      id: `manual-${Date.now()}`,
      title,
      company,
      location,
      description: structuredDescription || description,
      url: "",
      source: "manual",
      salary: salary || undefined,
    };
  }

  private extractTitle(lines: string[]): string {
    const titlePatterns = [
      /^job title:\s*(.+)/i,
      /^position:\s*(.+)/i,
      /^role:\s*(.+)/i,
      /^we are looking for (?:a |an )?(.+)/i,
    ];
    for (const pattern of titlePatterns) {
      const match = lines[0]?.match(pattern);
      if (match) return match[1].trim();
    }
    return lines[0]?.substring(0, 100) || "Untitled Position";
  }

  private extractCompany(lines: string[]): string {
    const companyPatterns = [
      /company:\s*(.+)/i,
      /organization:\s*(.+)/i,
      /at\s+(.+?)(?:\s*[-–|]|$)/i,
    ];
    for (const line of lines.slice(0, 5)) {
      for (const pattern of companyPatterns) {
        const match = line.match(pattern);
        if (match) return match[1].trim();
      }
    }
    return "Unknown Company";
  }

  private extractLocation(text: string): string {
    const locationPatterns = [
      /location:\s*(.+)/i,
      /(?:remote|hybrid|on-site|onsite|in-office)/i,
    ];
    for (const pattern of locationPatterns) {
      const match = text.match(pattern);
      if (match) return match[1]?.trim() || match[0].trim();
    }
    return "";
  }

  private extractRequirements(text: string): string[] {
    const sectionMatch = text.match(/(?:requirements|qualifications|must have|required skills|you(?:'ll| will) need)[:\s]*\n([\s\S]*?)(?:\n\n|\n(?:responsibilities| duties|what you(?:'ll| will) do|benefits|about us|nice to have))/i);
    if (!sectionMatch) return [];
    return this.parseBulletPoints(sectionMatch[1]);
  }

  private extractResponsibilities(text: string): string[] {
    const sectionMatch = text.match(/(?:responsibilities|duties|what you(?:'ll| will) do|the role)[:\s]*\n([\s\S]*?)(?:\n\n|\n(?:requirements|qualifications|must have|benefits|about us|nice to have))/i);
    if (!sectionMatch) return [];
    return this.parseBulletPoints(sectionMatch[1]);
  }

  private extractSalary(text: string): string | null {
    const match = text.match(/\$[\d,]+(?:\s*[-–]\s*\$[\d,]+)?(?:\s*(?:per|\/)\s*(?:year|annum|month|hour|hr))?/i);
    return match ? match[0].trim() : null;
  }

  private parseBulletPoints(section: string): string[] {
    return section
      .split("\n")
      .map((line) => line.replace(/^[\s]*[-•*→]\s*/, "").trim())
      .filter((line) => line.length > 3 && line.length < 200);
  }
}
