import axios from "axios";

export interface GitHubProject {
  name: string;
  description: string;
  url: string;
  repoUrl: string;
  readme: string;
  languages: string[];
  stars: number;
  forks: number;
  topics: string[];
  lastUpdated: string;
}

export interface GitHubProfileData {
  username: string;
  name: string;
  bio: string;
  avatarUrl: string;
  publicRepos: number;
  followers: number;
  projects: GitHubProject[];
}

// Turns a raw README (markdown, possibly with HTML/badges/code blocks) into
// a short plain-text description by stripping formatting noise and taking
// the first substantial paragraph.
function summarizeReadme(markdown: string): string {
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, " ") // fenced code blocks
    .replace(/`[^`]*`/g, " ") // inline code
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images/badges
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links -> link text
    .replace(/<[^>]+>/g, " ") // HTML tags
    .replace(/^#{1,6}\s+/gm, "") // heading markers
    .replace(/^[-*]{3,}$/gm, "") // horizontal rules
    .replace(/^[-*+]\s+/gm, "") // list bullets

  const candidates = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  for (const line of candidates) {
    const wordCount = line.split(/\s+/).length
    if (wordCount < 6) continue // skip title-only lines, stray badge remnants
    if (/^(table of contents|contents|license|installation|usage)$/i.test(line)) continue
    return line.length > 220 ? `${line.slice(0, 217).trimEnd()}...` : line
  }

  return ""
}

export class GitHubSync {
  private apiBase = "https://api.github.com";

  private authHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github.v3+json",
    };
    const authToken = (token || process.env.GITHUB_TOKEN)?.trim();
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  }

  /** Resolves the GitHub username tied to an API token, so the user doesn't
   * have to type it in separately when they've already provided a token. */
  async fetchUsernameFromToken(token: string): Promise<string> {
    const res = await axios.get(`${this.apiBase}/user`, {
      headers: this.authHeaders(token),
      timeout: 15000,
    });
    return res.data.login;
  }

  private async fetchReadme(
    owner: string,
    repo: string,
    headers: Record<string, string>
  ): Promise<string> {
    try {
      const res = await axios.get(`${this.apiBase}/repos/${owner}/${repo}/readme`, {
        headers,
        timeout: 10000,
      });
      return Buffer.from(res.data.content, res.data.encoding || "base64").toString("utf-8");
    } catch {
      return ""; // no README, or couldn't fetch it — not fatal
    }
  }

  private async fetchLanguages(languagesUrl: string, headers: Record<string, string>): Promise<string[]> {
    try {
      const res = await axios.get(languagesUrl, { headers, timeout: 10000 });
      return Object.keys(res.data);
    } catch {
      return [];
    }
  }

  async fetchProfile(username: string, token?: string): Promise<GitHubProfileData> {
    const headers = this.authHeaders(token);

    let userResponse, reposResponse;
    try {
      [userResponse, reposResponse] = await Promise.all([
        axios.get(`${this.apiBase}/users/${username}`, { headers, timeout: 15000 }),
        axios.get(`${this.apiBase}/users/${username}/repos`, {
          headers,
          params: { sort: "updated", direction: "desc", per_page: 30 },
          timeout: 15000,
        }),
      ]);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 404) {
          throw new Error(`GitHub user "${username}" not found.`);
        }
        if (err.response?.status === 401) {
          throw new Error(
            `GitHub rejected the configured token as invalid ("Bad credentials"). It may be expired, revoked, or mistyped — generate a fresh token at github.com/settings/tokens and update it in Settings.`
          );
        }
        if (err.response?.status === 403 && err.response?.headers?.["x-ratelimit-remaining"] === "0") {
          const resetAt = err.response.headers["x-ratelimit-reset"];
          const resetTime = resetAt ? new Date(Number(resetAt) * 1000).toLocaleTimeString() : "shortly";
          throw new Error(
            token || process.env.GITHUB_TOKEN
              ? `GitHub API rate limit exceeded even with a token configured. Resets at ${resetTime}.`
              : `GitHub API rate limit exceeded (unauthenticated requests are limited to 60/hour). Add a GITHUB_TOKEN to raise this to 5,000/hour. Resets at ${resetTime}.`
          );
        }
      }
      throw err;
    }

    const repos = reposResponse.data;
    // Fetched with limited concurrency rather than one repo fully at a
    // time — 30 repos previously meant up to 60 sequential requests
    // (languages + readme per repo), which is both slow and a fast way to
    // burn through GitHub's unauthenticated rate limit (60/hour) in a
    // single sync.
    const CONCURRENCY = 5;
    const nonForkRepos = repos.filter((r: { fork?: boolean }) => !r.fork);
    const projects: GitHubProject[] = new Array(nonForkRepos.length);

    let index = 0;
    async function worker(this: GitHubSync) {
      while (index < nonForkRepos.length) {
        const i = index++;
        const repo = nonForkRepos[i];
        const [languages, readme] = await Promise.all([
          this.fetchLanguages(repo.languages_url, headers),
          this.fetchReadme(username, repo.name, headers),
        ]);

        const description = repo.description || (readme ? summarizeReadme(readme) : "");

        projects[i] = {
          name: repo.name,
          description,
          repoUrl: repo.html_url,
          url: repo.homepage || "",
          readme,
          languages,
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          topics: repo.topics || [],
          lastUpdated: repo.updated_at,
        };
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, nonForkRepos.length) }, () => worker.call(this)));

    return {
      username,
      name: userResponse.data.name || username,
      bio: userResponse.data.bio || "",
      avatarUrl: userResponse.data.avatar_url,
      publicRepos: userResponse.data.public_repos,
      followers: userResponse.data.followers,
      projects,
    };
  }
}
