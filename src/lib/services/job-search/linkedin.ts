import axios from "axios";
import * as cheerio from "cheerio";
import type { JobSearchParams, JobSearchResult } from "./index";
import { parseRelativeDate, normalizeSeniority, normalizeJobType } from "./index";
import { postingId } from "./job-id";
import { SourceUnavailableError } from "./unavailable";

const LINKEDIN_EXPERIENCE: Record<string, string> = {
  internship: "1",
  entry: "2",
  associate: "3",
  "mid-senior": "4",
  director: "5",
  executive: "6",
};

const LINKEDIN_JOB_TYPE: Record<string, string> = {
  "full-time": "F",
  "part-time": "P",
  contract: "C",
  temporary: "T",
  internship: "I",
};

const RETRY_DELAYS_MS = [4_000, 12_000];

export class LinkedInScraper {
  private baseUrl = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";

  // Ten results a page.
  async search(params: JobSearchParams): Promise<JobSearchResult[]> {
    const found: JobSearchResult[] = [];
    for (let page = 1; page <= (params.pages ?? 1); page++) {
      if (page > 1) await new Promise((resolve) => setTimeout(resolve, 1500));
      try {
        const jobs = await this.searchPage({ ...params, page });
        found.push(...jobs);
        if (jobs.length < 10) break;
      } catch (err) {
        // What the first pages gave is still good.
        if (page === 1) throw err;
        break;
      }
    }
    return found;
  }

  private async searchPage(params: JobSearchParams): Promise<JobSearchResult[]> {
    const url = this.buildUrl(params);
    const response = await this.get(url);

    if (response.status === 999 || response.status === 429) {
      throw new SourceUnavailableError("LinkedIn is limiting searches from this connection right now. Try again in a few minutes.", true);
    }
    if (response.status >= 400) {
      throw new Error(`LinkedIn returned status ${response.status}`);
    }

    const jobs = this.parseResults(response.data);
    if (jobs.length === 0 && typeof response.data === "string" && response.data.length < 500) {
      // Only a doctype and an empty comment: LinkedIn's way to say no results.
      if (!response.data.replace(/<!doctype[^>]*>|<!--[\s\S]*?-->/gi, "").trim()) return [];
      // A suspiciously short body usually means we got a challenge/redirect
      // page rather than real search results.
      throw new Error("LinkedIn answered with something other than search results, so it may be blocking searches. Try again later.");
    }
    return jobs;
  }

  // 429 and 999 mean "too many requests": often a short pause is enough.
  private async get(url: string) {
    for (let attempt = 0; ; attempt++) {
      const response = await axios.get(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          Referer: "https://www.linkedin.com/jobs/search",
        },
        timeout: 15000,
        validateStatus: (status) => status < 500,
      });
      if ((response.status !== 429 && response.status !== 999) || attempt >= RETRY_DELAYS_MS.length) return response;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }

  private buildUrl(params: JobSearchParams): string {
    const searchParams = new URLSearchParams({
      keywords: params.keywords,
      ...(params.location && { location: params.location }),
      ...(params.page && { start: String((params.page - 1) * 10) }),
    });
    const seniority = normalizeSeniority(params.seniorityLevel);
    if (seniority) searchParams.set("f_E", LINKEDIN_EXPERIENCE[seniority]);
    const jobType = normalizeJobType(params.jobType);
    if (jobType) searchParams.set("f_JT", LINKEDIN_JOB_TYPE[jobType]);
    if (params.remote) searchParams.set("f_WT", "2");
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
          id: postingId("linkedin", {
            title,
            company,
            location,
            url,
            boardId: ($el.attr("data-entity-urn") || $el.find("[data-entity-urn]").first().attr("data-entity-urn"))?.match(/(\d{6,})$/)?.[1],
          }),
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
}
