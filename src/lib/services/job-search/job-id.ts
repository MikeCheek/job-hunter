import { createHash } from "crypto";

export interface PostingIdentity {
  title: string;
  company: string;
  location?: string | null;
  url?: string | null;
  // The board's own id for the posting, when the page exposes it.
  boardId?: string | null;
}

function boardIdFromUrl(source: string, url: string | null | undefined): string | null {
  if (!url) return null;
  if (source === "linkedin") return url.match(/\/jobs\/view\/(?:[^/?#]*-)?(\d{6,})/)?.[1] ?? null;
  if (source === "indeed") return url.match(/[?&](?:jk|vjk)=([0-9a-z]+)/i)?.[1] ?? null;
  if (source === "adzuna") return url.match(/\/(?:details|land\/ad)\/(\d+)/)?.[1] ?? null;
  return null;
}

// Identifies one posting. Title and company alone are not enough: the same
// role is often open in several cities, or more than once.
export function postingId(source: string, posting: PostingIdentity): string {
  const boardId = posting.boardId || boardIdFromUrl(source, posting.url);
  if (boardId) return `${source}-${boardId}`;
  const key = [posting.title, posting.company, posting.location ?? ""].map((v) => v.trim().toLowerCase()).join("|");
  return `${source}-${createHash("sha1").update(key).digest("hex").slice(0, 20)}`;
}

// The id earlier versions saved jobs under, so a job that is already in the
// database is recognized instead of being added a second time.
export function legacyPostingId(source: string, title: string, company: string): string {
  const str = `${title}-${company}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return `${source}-${Math.abs(hash).toString(36)}`;
}

interface DedupableJob {
  id: string;
  title: string;
  company: string;
  location?: string;
  source: string;
}

// Drops repeats of a posting, and the same job listed on another board.
// Separate postings on one board are kept even if they look alike.
export function dedupePostings<T extends DedupableJob>(jobs: T[]): T[] {
  const ids = new Set<string>();
  const sourceOf = new Map<string, string>();
  return jobs.filter((job) => {
    if (ids.has(job.id)) return false;
    ids.add(job.id);
    const city = (job.location || "").split(",")[0];
    const key = [job.title, job.company, city].map((v) => v.trim().toLowerCase()).join("|");
    const seenOn = sourceOf.get(key);
    if (seenOn && seenOn !== job.source) return false;
    sourceOf.set(key, job.source);
    return true;
  });
}
