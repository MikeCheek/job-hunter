import axios from "axios";
import * as cheerio from "cheerio";
import type { JobSearchParams, JobSearchResult } from "./index";
import { parseRelativeDate } from "./index";

export class LinkedInScraper {
  private baseUrl = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";

  async search(params: JobSearchParams): Promise<JobSearchResult[]> {
    const url = this.buildUrl(params);
    const response = await axios.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.linkedin.com/jobs/search",
      },
      timeout: 15000,
      // LinkedIn's guest endpoint returns 999 (and sometimes 429) when it
      // detects automated/datacenter traffic. Let those through so we can
      // surface a clear reason instead of a generic axios throw.
      validateStatus: (status) => status < 500,
    });

    if (response.status === 999 || response.status === 429) {
      throw new Error(
        `LinkedIn blocked this request (status ${response.status}). This usually happens when scraping from a datacenter/cloud IP.`
      );
    }
    if (response.status >= 400) {
      throw new Error(`LinkedIn returned status ${response.status}`);
    }

    const jobs = this.parseResults(response.data);
    if (jobs.length === 0 && typeof response.data === "string" && response.data.length < 500) {
      // A suspiciously short body usually means we got a challenge/redirect
      // page rather than real search results.
      throw new Error("LinkedIn returned an unexpected empty/short response (likely blocked)");
    }
    return jobs;
  }

  private buildUrl(params: JobSearchParams): string {
    const searchParams = new URLSearchParams({
      keywords: params.keywords,
      ...(params.location && { location: params.location }),
      ...(params.page && { start: String((params.page - 1) * 25) }),
    });
    return `${this.baseUrl}?${searchParams.toString()}`;
  }

  private parseResults(html: string): JobSearchResult[] {
    const $ = cheerio.load(html);
    const jobs: JobSearchResult[] = [];

    $("li.jobs-search__result-card, .base-card, [data-entity-urn]").each((_, element) => {
      const $el = $(element);
      const title = $el.find(".base-search-card__title, h3").first().text().trim();
      const company = $el.find(".base-search-card__subtitle, h4").first().text().trim();
      const location = $el.find(".job-search-card__location").first().text().trim();
      const url = $el.find("a").first().attr("href")?.split("?")[0] || "";
      const description = $el.find(".base-search-card__snippet, p").first().text().trim();
      const timeEl = $el.find("time").first();
      const postedAt = parseRelativeDate(timeEl.attr("datetime") || timeEl.text());

      if (title) {
        jobs.push({
          id: this.generateId(title, company),
          title,
          company,
          location,
          description: description || "No description available",
          url,
          source: "linkedin",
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
    return `linkedin-${Math.abs(hash).toString(36)}`;
  }
}
