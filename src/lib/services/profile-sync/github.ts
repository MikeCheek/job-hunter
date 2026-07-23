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
    const authToken = token || process.env.GITHUB_TOKEN;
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

  async fetchProfile(username: string, token?: string): Promise<GitHubProfileData> {
    const headers = this.authHeaders(token);

    const userResponse = await axios.get(`${this.apiBase}/users/${username}`, {
      headers,
      timeout: 15000,
    });

    const reposResponse = await axios.get(`${this.apiBase}/users/${username}/repos`, {
      headers,
      params: {
        sort: "updated",
        direction: "desc",
        per_page: 30,
      },
      timeout: 15000,
    });

    const repos = reposResponse.data;
    const projects: GitHubProject[] = [];

    for (const repo of repos) {
      if (repo.fork) continue;

      let languages: string[] = [];
      try {
        const langResponse = await axios.get(repo.languages_url, { headers, timeout: 10000 });
        languages = Object.keys(langResponse.data);
      } catch {
        // skip languages if fetch fails
      }

      const readme = await this.fetchReadme(username, repo.name, headers);

      // Most repos don't have a GitHub description set — fall back to a
      // README-derived summary so the project isn't left with a blank one.
      const description = repo.description || (readme ? summarizeReadme(readme) : "");

      projects.push({
        name: repo.name,
        description,
        // repoUrl is always the GitHub repo page itself; url is the live/
        // deployed project site (GitHub's "homepage" field), which is a
        // different thing and was previously not captured at all.
        repoUrl: repo.html_url,
        url: repo.homepage || "",
        readme,
        languages,
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        topics: repo.topics || [],
        lastUpdated: repo.updated_at,
      });
    }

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
