import * as cheerio from "cheerio";
import { safeGet } from "@/lib/net/safe-fetch"

// Shape of the Node/browser request objects axios exposes, enough to read
// the final URL after redirects.
type RedirectedRequest = { res?: { responseUrl?: string }; responseURL?: string }

export interface LinkedInCompanyData {
  name: string;
  description: string;
  website: string;
  industry: string;
  size: string;
  location: string;
  logoUrl: string;
}

export class LinkedInCompanyAuthwallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LinkedInCompanyAuthwallError";
  }
}

export class LinkedInCompanySync {
  async fetchCompany(url: string): Promise<LinkedInCompanyData> {
    const response = await safeGet(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      timeout: 15000,
      maxRedirects: 5,
      validateStatus: (status) => status < 500,
    });

    const finalUrl: string =
      (response.request as RedirectedRequest | undefined)?.res?.responseUrl || (response.request as RedirectedRequest | undefined)?.responseURL || "";

    const $ = cheerio.load(response.data);
    const pageTitle = $("title").text();

    // Open Graph tags are usually server-rendered regardless of auth state
    // (LinkedIn wants good link-preview behavior for shares) — try these
    // first, since they often survive even when the rest of the page is
    // walled off.
    const ogTitle = $('meta[property="og:title"]').attr("content")?.trim() || "";
    const ogDescription = $('meta[property="og:description"]').attr("content")?.trim() || "";
    const ogImage = $('meta[property="og:image"]').attr("content")?.trim() || "";

    const hitAuthwall =
      finalUrl.includes("/authwall") ||
      finalUrl.includes("/login") ||
      finalUrl.includes("/uas/login") ||
      $("#authwall, .authwall, .join-form").length > 0 ||
      /sign in|join linkedin|log in/i.test(pageTitle);

    if (hitAuthwall && !ogTitle) {
      // Completely blocked, not even meta tags available.
      throw new LinkedInCompanyAuthwallError(
        "LinkedIn redirected this request to its login wall, and no preview information (Open Graph tags) was available either. LinkedIn requires a logged-in session to view company pages for any non-logged-in visitor — this is normal LinkedIn behavior, not something this app can bypass."
      );
    }

    // Best-effort selectors for the fuller page content, where present —
    // will usually be empty if the authwall triggered, in which case the
    // Open Graph fallbacks above carry the result instead.
    const description =
      $("section.org-about-module p, .org-about-us-organization-description p").first().text().trim() ||
      ogDescription;
    const industry = $("[data-test-id='about-us__industry'] dd, .org-page-details__definition-text")
      .first()
      .text()
      .trim();
    const size = $("[data-test-id='about-us__size'] dd").first().text().trim();
    const location = $("[data-test-id='about-us__headquarters'] dd").first().text().trim();
    const website = $("[data-test-id='about-us__website'] dd a, a.link-without-visited-state")
      .first()
      .attr("href") || "";

    const name = ogTitle.replace(/\s*\|\s*LinkedIn\s*$/i, "").trim();

    if (!name && !description) {
      throw new Error(
        "Couldn't extract any company details from this LinkedIn page — the page may not have loaded the expected content."
      );
    }

    return {
      name,
      description,
      website,
      industry,
      size,
      location,
      logoUrl: ogImage,
    };
  }
}
