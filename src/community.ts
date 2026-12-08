import { COMMUNITY_API } from './config';
import { canonicalPlatform } from './data';
import { isRecord, isText } from './store';

/**
 * Community builds client. Talks to the Cloudflare Worker in worker/ when COMMUNITY_API is set.
 * Until then (and in the preview) it runs in preview mode: shared builds, votes and clicks are
 * kept in this browser only, so the whole flow can be tried before the service is connected.
 */

export interface CommunityBuild {
  id: string;
  platform: string;
  name: string;
  note: string;
  parts: string[];
  createdAt: string;
  votes: number;
  clicks: number;
}

export type CommunitySort = 'top' | 'new' | 'bought';

export const communityLive = !!COMMUNITY_API;

const MY_VOTES_KEY = 'firearm-designer:votes:v1';
const PREVIEW_KEY = 'firearm-designer:community-preview:v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not persisted */ }
}

/** Builds this visitor has voted for, so the vote button shows its state. */
export const myVotes = () => {
  // What is kept is a list of build ids. Anything else kept there reads as no votes, and a list keeps its entries that are text.
  const kept = readJson<unknown>(MY_VOTES_KEY, []);
  return new Set(Array.isArray(kept) ? kept.filter(isText) : []);
};
function setMyVote(id: string, on: boolean) {
  const s = myVotes();
  if (on) s.add(id); else s.delete(id);
  writeJson(MY_VOTES_KEY, [...s]);
}

const UNREACHABLE = "Couldn't reach the community service. Check your connection and try again.";
const NOT_RESPONDING = 'The community service is not responding. Please try again.';

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  // A request that hangs is given up on after 10 seconds, like the alert calls (src/alerts.ts), and reads as unreachable.
  // A browser from before AbortSignal.timeout (Safari before 16, Chrome before 103, Firefox before 100) sends the request with no limit, as before.
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined;
  let res: Response;
  try {
    res = await fetch(COMMUNITY_API.replace(/\/$/, '') + path, {
      ...init,
      headers: init?.body ? { 'content-type': 'application/json' } : undefined,
      ...(signal ? { signal } : {}),
    });
  } catch {
    throw new Error(UNREACHABLE);
  }
  const body: unknown = await res.json().catch(() => ({}));
  // Time ran out while the answer was still arriving: there is no answer to read.
  if (signal?.aborted) throw new Error(UNREACHABLE);
  // The service's own reason is shown when it gives one as text. The status goes along, so a caller can tell "not there" (getBuild).
  if (!res.ok) throw Object.assign(new Error(isRecord(body) && isText(body.error) ? body.error : NOT_RESPONDING), { status: res.status });
  return body as T;
}

/**
 * One build out of an answer, or null when it isn't one the page can draw: every field of its own type. A build shared
 * without a note may come with none. Anything else in the row is left unread.
 */
function sentBuild(row: unknown): CommunityBuild | null {
  if (!isRecord(row)) return null;
  const { id, platform, name, parts, createdAt, votes, clicks } = row;
  const note = row.note ?? '';
  if (!isText(id) || !isText(platform) || !isText(name) || !isText(note) || !Array.isArray(parts) || !parts.every(isText)) return null;
  if (!isText(createdAt) || typeof votes !== 'number' || typeof clicks !== 'number') return null;
  return { id, platform, name, note, parts, createdAt, votes, clicks };
}

/** The list in an answer, without the rows that aren't builds. An answer with no list is the service not responding. */
function sentBuilds(body: unknown): CommunityBuild[] {
  if (!isRecord(body) || !Array.isArray(body.builds)) throw new Error(NOT_RESPONDING);
  return body.builds.map(sentBuild).filter((b): b is CommunityBuild => !!b);
}

/** The one build in an answer, or undefined when the answer has none the page can draw. */
const sentOne = (body: unknown) => (isRecord(body) ? sentBuild(body.build) : null) ?? undefined;

/** sentOne, for an answer that is nothing without its build: none is the service not responding. */
function sentOneOrFail(body: unknown): CommunityBuild {
  const build = sentOne(body);
  if (!build) throw new Error(NOT_RESPONDING);
  return build;
}

/* --------------------------------------------------------- preview mode store */

interface PreviewRow extends CommunityBuild { voteLog: number[]; clickLog: number[] }
const previewRows = () => readJson<PreviewRow[]>(PREVIEW_KEY, []);
const savePreview = (rows: PreviewRow[]) => writeJson(PREVIEW_KEY, rows);
const strip = ({ voteLog: _v, clickLog: _c, ...b }: PreviewRow): CommunityBuild => b;
const ORDER: Record<CommunitySort, (a: CommunityBuild, b: CommunityBuild) => number> = {
  top: (a, b) => b.votes - a.votes || b.clicks - a.clicks || b.createdAt.localeCompare(a.createdAt),
  new: (a, b) => b.createdAt.localeCompare(a.createdAt),
  bought: (a, b) => b.clicks - a.clicks || b.votes - a.votes || b.createdAt.localeCompare(a.createdAt),
};
function updatePreview(id: string, fn: (r: PreviewRow) => void) {
  const rows = previewRows();
  const row = rows.find((r) => r.id === id);
  if (row) { fn(row); savePreview(rows); }
  return row ? strip(row) : undefined;
}

/* ------------------------------------------------------------------- calls */

/** Builds shared before the Glock 17, 19 and 26 became one builder carry the old platform id. */
const current = (b: CommunityBuild): CommunityBuild => ({ ...b, platform: canonicalPlatform(b.platform) });

/** `platform` is one platform id or several joined with commas (a family filter). */
export async function listBuilds(platform: string | null, sort: CommunitySort): Promise<CommunityBuild[]> {
  if (communityLive) {
    // 60 is the most the service gives in one answer; without a limit it gives 24.
    const q = new URLSearchParams({ sort, ...(platform ? { platform } : {}), limit: '60' });
    return sentBuilds(await api<unknown>(`/api/builds?${q}`)).map(current);
  }
  return previewRows().map(strip).map(current).filter((r) => !platform || platform.split(',').includes(r.platform)).sort(ORDER[sort]);
}

/**
 * One build by id, or undefined if it was removed or is for a shelved platform: the service answers that it isn't
 * there (404, or 410 gone). Any other failure throws, so "not reached" is never taken for "removed".
 */
export async function getBuild(id: string): Promise<CommunityBuild | undefined> {
  if (communityLive) {
    const got = await api<unknown>(`/api/builds/${id}`).catch((e: { status?: number }) => {
      if (e.status === 404 || e.status === 410) return undefined;
      throw e;
    });
    return got === undefined ? undefined : current(sentOneOrFail(got));
  }
  const row = previewRows().find((r) => r.id === id);
  return row ? current(strip(row)) : undefined;
}

/** The week's best: votes plus half-weight buy clicks in the last 7 days. */
export async function featuredBuilds(): Promise<CommunityBuild[]> {
  if (communityLive) return sentBuilds(await api<unknown>('/api/featured')).map(current);
  const since = Date.now() - 7 * 86_400_000;
  const score = (r: PreviewRow) => r.voteLog.filter((t) => t > since).length + 0.5 * r.clickLog.filter((t) => t > since).length;
  return previewRows().filter((r) => score(r) > 0).sort((a, b) => score(b) - score(a)).slice(0, 3).map(strip).map(current);
}

export async function shareBuild(platform: string, name: string, note: string, parts: string[]): Promise<CommunityBuild> {
  if (communityLive)
    return sentOneOrFail(await api<unknown>('/api/builds', { method: 'POST', body: JSON.stringify({ platform, name, note, parts }) }));
  const build: PreviewRow = {
    id: Math.random().toString(36).slice(2, 12).padEnd(10, '0'),
    platform, name, note, parts, createdAt: new Date().toISOString(), votes: 0, clicks: 0, voteLog: [], clickLog: [],
  };
  savePreview([build, ...previewRows()]);
  return strip(build);
}

/** The vote is kept as this visitor's only once the service has counted it. */
export async function setVote(id: string, on: boolean): Promise<CommunityBuild | undefined> {
  if (communityLive) {
    // A good status means the vote was counted, whatever came with it; a build the page can't draw is left out of the answer.
    const build = sentOne(await api<unknown>(`/api/builds/${id}/${on ? 'vote' : 'unvote'}`, { method: 'POST' }));
    setMyVote(id, on);
    return build;
  }
  setMyVote(id, on);
  return updatePreview(id, (r) => {
    r.votes = Math.max(0, r.votes + (on ? 1 : -1));
    if (on) r.voteLog.push(Date.now()); else r.voteLog.pop();
  });
}

/** Counts a click through to a retailer while this community build is open. */
export async function recordBuyClick(id: string) {
  if (communityLive) {
    await api(`/api/builds/${id}/click`, { method: 'POST' }).catch(() => undefined);
    return;
  }
  updatePreview(id, (r) => { r.clicks += 1; r.clickLog.push(Date.now()); });
}

export async function reportBuild(id: string) {
  if (communityLive) {
    await api(`/api/builds/${id}/report`, { method: 'POST' });
    return;
  }
  savePreview(previewRows().filter((r) => r.id !== id));
}
