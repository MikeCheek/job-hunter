import axios from "axios";
import * as cheerio from "cheerio";
import type { JobSearchParams, JobSearchResult } from "./index";
import { parseRelativeDate } from "./index";

export class IndeedScraper {
  private baseUrl = "https://www.indeed.com/jobs";

  async search(params: JobSearchParams): Promise<JobSearchResult[]> {
    const url = this.buildUrl(params);
    const response = await axios.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.indeed.com/",
      },
      timeout: 15000,
      // Indeed's Cloudflare bot-protection typically responds with a
      // 403/503 challenge page rather than letting axios throw naturally.
      validateStatus: (status) => status < 500,
    });

    if (response.status === 403 || response.status === 503) {
      throw new Error(
        `Indeed blocked this request (status ${response.status}). Indeed aggressively blocks non-browser requests, especially from cloud/datacenter IPs.`
      );
    }
    if (response.status >= 400) {
      throw new Error(`Indeed returned status ${response.status}`);
    }
    if (typeof response.data === "string" && /cf-browser-verification|Additional Verification Required|cf_chl_/i.test(response.data)) {
      throw new Error("Indeed returned a bot-verification challenge page (request was blocked)");
    }

    return this.parseResults(response.data);
  }

  private buildUrl(params: JobSearchParams): string {
    const q = params.keywords;
    const parts = [`q=${encodeURIComponent(q)}`];
    if (params.location) {
      parts.push(`l=${encodeURIComponent(params.location)}`);
    }
    if (params.page) {
      parts.push(`start=${(params.page - 1) * 10}`);
    }
    return `${this.baseUrl}?${parts.join("&")}`;
  }

  private parseResults(html: string): JobSearchResult[] {
    const $ = cheerio.load(html);
    const jobs: JobSearchResult[] = [];

    $("div.job_seen_beacon, .result, .jobsearch-SerpJobCard").each((_, element) => {
      const $el = $(element);
      const titleEl = $el.find("h2.jobTitle a, a.jcs-JobTitle, .jobTitle a").first();
      const title = titleEl.text().trim();
      const company = $el.find("span.companyName").first().text().trim() ||
        $el.find("[data-testid='company-name']").first().text().trim();
      const location = $el.find("div.companyLocation").first().text().trim() ||
        $el.find("[data-testid='text-location']").first().text().trim();
      const href = titleEl.attr("href") || "";
      const url = href.startsWith("http") ? href : `https://www.indeed.com${href}`;
      const description = $el.find(".job-snippet, .jobCardShelfContainer").first().text().trim();
      const postedText = $el.find(".date, [data-testid='myJobsStateDate']").first().text().trim();
      const postedAt = parseRelativeDate(postedText);

      if (title) {
        jobs.push({
          id: this.generateId(title, company),
          title,
          company,
          location,
          description: description || "No description available",
          url,
          source: "indeed",
          postedAt,
        });
      }
    });

    return jobs;
  }

  private generateId(title: string, company: string): string {
    const str = `${title}-${company}`;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return `indeed-${Math.abs(hash).toString(36)}`;
  }
}
