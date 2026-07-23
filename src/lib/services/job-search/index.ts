import { LinkedInScraper } from "./linkedin";
import { IndeedScraper } from "./indeed";
import { ManualJobService } from "./manual";

export interface JobSearchParams {
  keywords: string;
  location?: string;
  page?: number;
}

export interface JobSearchResult {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
  source: string;
  postedAt?: string;
  salary?: string;
}

// Job boards show posting dates as relative text ("2 days ago", "Just
// posted") rather than a plain date almost everywhere, and occasionally as
// a real datetime attribute — handle both.
export function parseRelativeDate(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  const now = new Date();

  if (/just posted|today|just now/.test(t)) return now.toISOString();

  const hoursMatch = t.match(/(\d+)\s*hour/);
  if (hoursMatch) {
    return new Date(now.getTime() - parseInt(hoursMatch[1]) * 60 * 60 * 1000).toISOString();
  }

  const daysMatch = t.match(/(\d+)\s*\+?\s*day/);
  if (daysMatch) {
    return new Date(now.getTime() - parseInt(daysMatch[1]) * 24 * 60 * 60 * 1000).toISOString();
  }

  const weeksMatch = t.match(/(\d+)\s*week/);
  if (weeksMatch) {
    return new Date(now.getTime() - parseInt(weeksMatch[1]) * 7 * 24 * 60 * 60 * 1000).toISOString();
  }

  const monthsMatch = t.match(/(\d+)\s*month/);
  if (monthsMatch) {
    const d = new Date(now);
    d.setMonth(d.getMonth() - parseInt(monthsMatch[1]));
    return d.toISOString();
  }

  // Try parsing as a literal date (e.g. a datetime="..." attribute value).
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();

  return undefined;
}

export class JobSearchService {
  private linkedinScraper: LinkedInScraper;
  private indeedScraper: IndeedScraper;
  private manualService: ManualJobService;

  constructor() {
    this.linkedinScraper = new LinkedInScraper();
    this.indeedScraper = new IndeedScraper();
    this.manualService = new ManualJobService();
  }

  async searchLinkedIn(params: JobSearchParams): Promise<JobSearchResult[]> {
    return this.linkedinScraper.search(params);
  }

  async searchIndeed(params: JobSearchParams): Promise<JobSearchResult[]> {
    return this.indeedScraper.search(params);
  }

  async addManualJob(description: string): Promise<JobSearchResult> {
    return this.manualService.parseJobDescription(description);
  }

  async search(params: JobSearchParams & { sources?: string[] }): Promise<{
    results: JobSearchResult[];
    sourceErrors: Record<string, string>;
  }> {
    const sources = params.sources || ["linkedin", "indeed"];
    const results: JobSearchResult[] = [];
    const sourceErrors: Record<string, string> = {};

    const labeled = sources.map((source) => {
      switch (source) {
        case "linkedin":
          return { source, promise: this.searchLinkedIn(params) };
        case "indeed":
          return { source, promise: this.searchIndeed(params) };
        default:
          return { source, promise: Promise.resolve([]) };
      }
    });

    const sourceResults = await Promise.allSettled(labeled.map((l) => l.promise));
    sourceResults.forEach((result, i) => {
      if (result.status === "fulfilled") {
        results.push(...result.value);
      } else {
        const source = labeled[i].source;
        const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
        sourceErrors[source] = message;
        console.warn(`${source} job search failed:`, message);
      }
    });

    return { results, sourceErrors };
  }
}

export { LinkedInScraper } from "./linkedin";
export { IndeedScraper } from "./indeed";
export { ManualJobService } from "./manual";
