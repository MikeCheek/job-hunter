import axios from "axios";
import * as cheerio from "cheerio";

export interface KaggleItem {
  name: string;
  description: string;
  url: string;
  type: "notebook" | "dataset" | "competition";
  votes?: number;
  language?: string;
}

export interface KaggleProfileData {
  username: string;
  notebooks: KaggleItem[];
  datasets: KaggleItem[];
  competitions: KaggleItem[];
}

export interface KaggleCredentials {
  username?: string;
  key?: string;
}

export class KaggleSync {
  private apiBase = "https://www.kaggle.com/api/v1";

  async fetchProfile(username: string, credentials?: KaggleCredentials): Promise<KaggleProfileData> {
    const apiUsername = credentials?.username || process.env.KAGGLE_USERNAME;
    const apiKey = credentials?.key || process.env.KAGGLE_KEY;
    const hasCredentials = Boolean(apiUsername && apiKey);

    if (!hasCredentials) {
      // The Kaggle public API requires authenticated Basic Auth on every
      // endpoint (not just user-restricted ones) — without credentials it
      // will 401 on all three calls, so skip straight to scraping.
      return this.fetchViaScraping(username);
    }

    try {
      const data = await this.fetchViaApi(username, apiUsername!, apiKey!);
      const total = data.notebooks.length + data.datasets.length + data.competitions.length;
      if (total === 0) {
        // Credentials present but nothing came back (e.g. wrong username,
        // or the account genuinely has no public kernels/datasets) — try
        // scraping as a fallback rather than reporting a false "0 items".
        return this.fetchViaScraping(username);
      }
      return data;
    } catch (err) {
      console.warn("Kaggle API failed, falling back to scraping:", err instanceof Error ? err.message : err);
      return this.fetchViaScraping(username);
    }
  }

  private async fetchViaApi(username: string, apiUsername: string, apiKey: string): Promise<KaggleProfileData> {
    const auth = Buffer.from(`${apiUsername}:${apiKey}`).toString("base64");
    const headers: Record<string, string> = { Authorization: `Basic ${auth}` };

    const [datasetsRes, kernelsRes] = await Promise.allSettled([
      axios.get(`${this.apiBase}/datasets/list`, {
        headers,
        // Kaggle's API filters by the "user" param, not "owner".
        params: { user: username, pageSize: 20 },
        timeout: 15000,
      }),
      axios.get(`${this.apiBase}/kernels/list`, {
        headers,
        params: { user: username, pageSize: 20 },
        timeout: 15000,
      }),
    ]);

    const notebooks: KaggleItem[] = [];
    const datasets: KaggleItem[] = [];
    // Kaggle's public API has no endpoint to list a specific user's
    // *entered* competitions, so we don't fabricate one here.
    const competitions: KaggleItem[] = [];

    if (datasetsRes.status === "fulfilled") {
      for (const item of datasetsRes.value.data) {
        datasets.push({
          name: item.ref || item.id || "",
          description: item.description || "",
          url: `https://www.kaggle.com/datasets/${username}/${item.slug || ""}`,
          type: "dataset",
          language: item.language || undefined,
        });
      }
    }

    if (kernelsRes.status === "fulfilled") {
      for (const item of kernelsRes.value.data) {
        notebooks.push({
          name: item.title || item.ref || "",
          description: "",
          url: item.ref ? `https://www.kaggle.com/${item.ref}` : "",
          type: "notebook",
          language: item.language || undefined,
        });
      }
    }

    if (datasetsRes.status === "rejected" && kernelsRes.status === "rejected") {
      const reason = datasetsRes.status === "rejected" ? datasetsRes.reason : null
      const message = reason instanceof Error ? reason.message : "Both Kaggle API calls failed"
      throw new Error(message)
    }

    return { username, notebooks, datasets, competitions };
  }

  private async fetchViaScraping(username: string): Promise<KaggleProfileData> {
    try {
      const response = await axios.get(`https://www.kaggle.com/${username}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        timeout: 15000,
      });

      const $ = cheerio.load(response.data);
      const notebooks: KaggleItem[] = [];
      const datasets: KaggleItem[] = [];
      const competitions: KaggleItem[] = [];

      $("[class*='notebook'], [class*='dataset']").each((_, el) => {
        const $el = $(el);
        const title = $el.find("a, h3, .title").first().text().trim();
        const href = $el.find("a").first().attr("href") || "";
        if (title) {
          notebooks.push({
            name: title,
            description: "",
            url: href.startsWith("http") ? href : `https://www.kaggle.com${href}`,
            type: "notebook",
          });
        }
      });

      return { username, notebooks, datasets, competitions };
    } catch (err) {
      // Kaggle profile pages are a client-rendered SPA — static HTML
      // scraping almost never finds anything real. This path exists only
      // as a last resort when no API credentials are configured at all.
      console.warn("Kaggle scraping fallback found nothing:", err instanceof Error ? err.message : err);
      return { username, notebooks: [], datasets: [], competitions: [] };
    }
  }
}
