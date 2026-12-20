import * as cheerio from "cheerio";
import { safeGet } from "@/lib/net/safe-fetch"

export interface PortfolioProject {
  name: string;
  description: string;
  url: string;
  technologies: string[];
}

export interface PortfolioData {
  url: string;
  title: string;
  bio: string;
  projects: PortfolioProject[];
  technologies: string[];
  links: { label: string; url: string }[];
}

export class PortfolioSync {
  async fetchSite(url: string): Promise<PortfolioData> {
    const response = await safeGet(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      timeout: 15000,
      maxRedirects: 5,
    });

    const $ = cheerio.load(response.data);
    const title = $("title").first().text().trim() || $("h1").first().text().trim();
    const bio = this.extractBio($);
    const projects = this.extractProjects($, url);
    const technologies = this.extractTechnologies($);
    const links = this.extractLinks($, url);

    return { url, title, bio, projects, technologies, links };
  }

  private extractBio($: cheerio.CheerioAPI): string {
    const selectors = [
      '[class*="about"] p',
      '[class*="bio"] p',
      '[id*="about"] p',
      '[id*="bio"] p',
      '[class*="intro"] p',
      ".hero p",
      "header p",
    ];

    for (const selector of selectors) {
      const text = $(selector).first().text().trim();
      if (text && text.length > 20) return text;
    }

    return $("meta[name='description']").attr("content") || "";
  }

  private extractProjects($: cheerio.CheerioAPI, baseUrl: string): PortfolioProject[] {
    const projects: PortfolioProject[] = [];
    const selectors = [
      '[class*="project"]',
      '[class*="portfolio"]',
      '[class*="card"]',
      '[class*="work"]',
      "article",
    ];

    for (const selector of selectors) {
      $(selector).each((_, el) => {
        const $el = $(el);
        const name = $el.find("h2, h3, h4, .title, [class*='title']").first().text().trim();
        const description = $el.find("p, .description, [class*='desc']").first().text().trim();
        const link = $el.find("a").first().attr("href") || "";
        const techs = $el
          .find('[class*="tag"], [class*="skill"], [class*="tech"], [class*="badge"]')
          .map((_, t) => $(t).text().trim())
          .get()
          .filter(Boolean);

        if (name && name.length < 200) {
          let resolvedUrl = "";
          if (link) {
            try {
              resolvedUrl = new URL(link, baseUrl).href;
            } catch {
              resolvedUrl = "";
            }
          }

          projects.push({
            name,
            description: description || "",
            url: resolvedUrl,
            technologies: techs,
          });
        }
      });

      if (projects.length > 0) break;
    }

    return projects;
  }

  private extractTechnologies($: cheerio.CheerioAPI): string[] {
    const techs = new Set<string>();
    $('[class*="skill"], [class*="tech"], [class*="tool"], [class*="badge"]').each((_, el) => {
      const text = $(el).text().trim();
      if (text && text.length < 50) techs.add(text);
    });
    return Array.from(techs);
  }

  private extractLinks($: cheerio.CheerioAPI, baseUrl: string): { label: string; url: string }[] {
    const links: { label: string; url: string }[] = [];
    const seen = new Set<string>();

    $("a[href]").each((_, el) => {
      const $el = $(el);
      const href = $el.attr("href") || "";
      const text = $el.text().trim();

      if (
        href &&
        !href.startsWith("#") &&
        !href.startsWith("mailto:") &&
        !href.startsWith("javascript:") &&
        text &&
        text.length < 50 &&
        !seen.has(href)
      ) {
        seen.add(href);
        try {
          const fullUrl = new URL(href, baseUrl).href;
          links.push({ label: text, url: fullUrl });
        } catch {
          // skip malformed hrefs rather than throwing
        }
      }
    });

    return links.slice(0, 20);
  }
}
