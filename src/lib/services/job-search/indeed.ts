import axios from "axios";
import * as cheerio from "cheerio";
import type { JobSearchParams, JobSearchResult } from "./index";
import { parseRelativeDate } from "./index";
import { indeedOrigin, indeedSearchUrl } from "./indeed-url";
import { postingId } from "./job-id";
import { SourceUnavailableError } from "./unavailable";

export { INDEED_DOMAIN_RE } from "./indeed-url";

const INDEED_BLOCKED = "Indeed doesn't let apps search it and blocked this request. Open the search there with the links in the results, and add the jobs you like with the Save button.";

export class IndeedScraper {
  async search(params: JobSearchParams): Promise<JobSearchResult[]> {
    const url = indeedSearchUrl(params);
    const origin = indeedOrigin(params.indeedDomain);
    const response = await axios.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: `${origin}/`,
      },
      timeout: 15000,
      // Indeed's Cloudflare bot-protection typically responds with a
      // 403/503 challenge page rather than letting axios throw naturally.
      validateStatus: () => true,
    });

    if (response.status === 403 || response.status === 503) {
      throw new SourceUnavailableError(INDEED_BLOCKED);
    }
    if (response.status >= 400) {
      throw new Error(`Indeed returned status ${response.status}`);
    }
    if (typeof response.data === "string" && /cf-browser-verification|Additional Verification Required|cf_chl_/i.test(response.data)) {
      throw new SourceUnavailableError(INDEED_BLOCKED);
    }

    return this.parseResults(response.data, origin);
  }

  private parseResults(html: string, origin: string): JobSearchResult[] {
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
      const url = href.startsWith("http") ? href : `${origin}${href}`;
      const description = $el.find(".job-snippet, .jobCardShelfContainer").first().text().trim();
      const postedText = $el.find(".date, [data-testid='myJobsStateDate']").first().text().trim();
      const postedAt = parseRelativeDate(postedText);

      if (title) {
        jobs.push({
          id: postingId("indeed", {
            title,
            company,
            location,
            url,
            boardId: titleEl.attr("data-jk"),
          }),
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
}
