import * as cheerio from "cheerio";
import { safeGet } from "@/lib/net/safe-fetch"

// Shape of the Node/browser request objects axios exposes, enough to read
// the final URL after redirects.
type RedirectedRequest = { res?: { responseUrl?: string }; responseURL?: string }

export interface LinkedInExperience {
  title: string;
  company: string;
  companyDescription: string;
  dateRange: string;
  current: boolean;
  description: string;
}

export interface LinkedInEducation {
  school: string;
  degree: string;
  field: string;
  dateRange: string;
}

export interface LinkedInProject {
  name: string;
  description: string;
  url: string;
  media: string[];
}

export interface LinkedInProfileData {
  name: string;
  headline: string;
  about: string;
  experiences: LinkedInExperience[];
  education: LinkedInEducation[];
  projects: LinkedInProject[];
}

export class LinkedInAuthwallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LinkedInAuthwallError";
  }
}

export class LinkedInSync {
  async fetchProfile(url: string): Promise<LinkedInProfileData> {
    const response = await safeGet(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      timeout: 15000,
      maxRedirects: 5,
      // Let 3xx/4xx through so we can inspect where we actually landed,
      // rather than have axios throw a generic error for them.
      validateStatus: (status) => status < 500,
    });

    const finalUrl: string =
      (response.request as RedirectedRequest | undefined)?.res?.responseUrl ||
      (response.request as RedirectedRequest | undefined)?.responseURL ||
      "";

    const $ = cheerio.load(response.data);
    const pageTitle = $("title").text();

    // LinkedIn shows an authwall (login page) to any visitor without a
    // valid session after just a couple of profile views — this is normal
    // LinkedIn behavior for all non-logged-in visitors, not something
    // specific to automated requests, and there's no legitimate way to
    // bypass it without actually being logged in.
    const hitAuthwall =
      finalUrl.includes("/authwall") ||
      finalUrl.includes("/login") ||
      finalUrl.includes("/uas/login") ||
      $("#authwall, .authwall, .join-form, [data-tracking-control-name*='authwall']").length > 0 ||
      /sign in|join linkedin|log in/i.test(pageTitle);

    if (hitAuthwall) {
      throw new LinkedInAuthwallError(
        "LinkedIn redirected this request to its login wall. LinkedIn requires a logged-in session to view full profile details (experience, education, projects) for any non-logged-in visitor after just a couple of page views — this is normal LinkedIn behavior, not something this app can bypass. There is no public API that provides this data without LinkedIn's business partner approval."
      );
    }

    const name =
      $('meta[property="og:title"]').attr("content")?.split(" | ")[0]?.trim() ||
      $("h1").first().text().trim();
    const headline = $('meta[property="og:description"]').attr("content")?.trim() || "";
    const about = $("section#about, [class*='about-section']").first().find("p").text().trim();

    const experiences = this.extractExperiences($);
    const education = this.extractEducation($);
    const projects = this.extractProjects($);

    if (
      !name &&
      experiences.length === 0 &&
      education.length === 0 &&
      projects.length === 0
    ) {
      throw new Error(
        "Couldn't extract any profile details from this LinkedIn page. LinkedIn typically only serves full profile data to logged-in sessions, so this is the expected outcome for most profiles when fetched this way."
      );
    }

    return { name, headline, about, experiences, education, projects };
  }

  // Best-effort only — these selectors target LinkedIn's public-profile
  // markup where it happens to be present, but LinkedIn's actual profile
  // content is almost always behind the authwall check above before this
  // code ever runs against real data.
  private extractExperiences($: cheerio.CheerioAPI): LinkedInExperience[] {
    const experiences: LinkedInExperience[] = [];
    $("section#experience li, [class*='experience-section'] li, [id*='experience'] li").each((_, el) => {
      const $el = $(el);
      const title = $el.find("h3, [class*='t-bold']").first().text().trim();
      const company = $el.find("h4, [class*='t-normal']").first().text().trim();
      const dateRange = $el.find("[class*='date'], [class*='t-black--light']").first().text().trim();
      const description = $el.find("p, [class*='description']").first().text().trim();
      if (title) {
        experiences.push({
          title,
          company,
          companyDescription: "",
          dateRange,
          current: /present/i.test(dateRange),
          description,
        });
      }
    });
    return experiences;
  }

  private extractEducation($: cheerio.CheerioAPI): LinkedInEducation[] {
    const education: LinkedInEducation[] = [];
    $("section#education li, [class*='education-section'] li, [id*='education'] li").each((_, el) => {
      const $el = $(el);
      const school = $el.find("h3, [class*='t-bold']").first().text().trim();
      const degree = $el.find("h4, [class*='t-normal']").first().text().trim();
      const dateRange = $el.find("[class*='date'], [class*='t-black--light']").first().text().trim();
      if (school) {
        education.push({ school, degree, field: "", dateRange });
      }
    });
    return education;
  }

  private extractProjects($: cheerio.CheerioAPI): LinkedInProject[] {
    const projects: LinkedInProject[] = [];
    $("section#projects li, [class*='project'] li, section[id*='featured'] li").each((_, el) => {
      const $el = $(el);
      const name = $el.find("h3, [class*='t-bold']").first().text().trim();
      const description = $el.find("p, [class*='description']").first().text().trim();
      const url = $el.find("a").first().attr("href") || "";
      const media: string[] = [];
      $el.find("img").each((__, img) => {
        const src = $(img).attr("src");
        if (src) media.push(src);
      });
      if (name) {
        projects.push({ name, description, url, media });
      }
    });
    return projects;
  }
}
