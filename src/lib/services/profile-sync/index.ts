import { GitHubSync } from "./github";
import { KaggleSync } from "./kaggle";
import { PortfolioSync } from "./portfolio";

export interface SyncResult {
  source: string;
  success: boolean;
  data?: any;
  error?: string;
}

export interface SyncProfile {
  githubUsername?: string;
  kaggleUsername?: string;
  portfolioUrl?: string;
  [key: string]: any;
}

export class ProfileSyncService {
  private githubSync: GitHubSync;
  private kaggleSync: KaggleSync;
  private portfolioSync: PortfolioSync;

  constructor() {
    this.githubSync = new GitHubSync();
    this.kaggleSync = new KaggleSync();
    this.portfolioSync = new PortfolioSync();
  }

  async syncAll(profile: SyncProfile): Promise<SyncResult[]> {
    const results: SyncResult[] = [];

    const tasks: Promise<SyncResult>[] = [];

    if (profile.githubUsername) {
      results.push(...(await this.syncGithub(profile.githubUsername)));
    }

    if (profile.kaggleUsername) {
      results.push(...(await this.syncKaggle(profile.kaggleUsername)));
    }

    if (profile.portfolioUrl) {
      results.push(...(await this.syncPortfolio(profile.portfolioUrl)));
    }

    return results;
  }

  async syncGithub(username: string): Promise<SyncResult[]> {
    try {
      const data = await this.githubSync.fetchProfile(username);
      return [{ source: "github", success: true, data }];
    } catch (error) {
      return [{ source: "github", success: false, error: (error as Error).message }];
    }
  }

  async syncKaggle(username: string): Promise<SyncResult[]> {
    try {
      const data = await this.kaggleSync.fetchProfile(username);
      return [{ source: "kaggle", success: true, data }];
    } catch (error) {
      return [{ source: "kaggle", success: false, error: (error as Error).message }];
    }
  }

  async syncPortfolio(url: string): Promise<SyncResult[]> {
    try {
      const data = await this.portfolioSync.fetchSite(url);
      return [{ source: "portfolio", success: true, data }];
    } catch (error) {
      return [{ source: "portfolio", success: false, error: (error as Error).message }];
    }
  }
}

export { GitHubSync } from "./github";
export { KaggleSync } from "./kaggle";
export { PortfolioSync } from "./portfolio";
