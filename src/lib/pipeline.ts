/**
 * Pure helpers for the career pipeline page: search, filter, sort and group
 * applications. Nothing here changes saved data.
 */
import type { Application, AppStatus } from "@app-types/index";

export type SortKey = "newest" | "oldest" | "updated" | "company" | "next-interview" | "stage";
export type AddedWithin = "any" | "7d" | "30d" | "90d";

/** Statuses that mean the application is finished. */
export const CLOSED_STATUSES: AppStatus[] = ["offer", "rejected", "withdrawn"];

/** Pipeline order, used for the "stage" sort. */
export const STAGE_RANK: Record<AppStatus, number> = {
  wishlist: 0,
  applied: 1,
  referred: 2,
  "interview-scheduled": 3,
  "technical-round": 4,
  "system-design-round": 5,
  offer: 6,
  rejected: 7,
  withdrawn: 8,
};

export interface PipelineFilters {
  query: string;
  statuses: AppStatus[];
  addedWithin: AddedWithin;
  hideClosed: boolean;
  /** Only applications with no update in QUIET_DAYS. */
  quietOnly?: boolean;
}

const DAY = 24 * 60 * 60 * 1000;
const WITHIN_DAYS: Record<Exclude<AddedWithin, "any">, number> = { "7d": 7, "30d": 30, "90d": 90 };

/** Company name reduced to a grouping key: "Acme Inc." and "acme" match. */
export function companyKey(company: string): string {
  return company
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(/\b(inc|llc|llp|ltd|limited|pvt|private|corp|corporation|co|gmbh|technologies|technology)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function time(iso: string | undefined): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

/** Days without a status change before an applied or referred entry counts as quiet. */
export const QUIET_DAYS = 21;

/** When the status last changed; older entries fall back to when they were added. */
const changed = (app: Pick<Application, "createdAt" | "statusChangedAt">) => time(app.statusChangedAt) || time(app.createdAt);

/** Applied or referred, and nothing has changed for QUIET_DAYS: worth a follow-up or closing. */
export function isQuiet(app: Pick<Application, "status" | "createdAt" | "statusChangedAt">, now = Date.now()): boolean {
  if (app.status !== "applied" && app.status !== "referred") return false;
  const since = changed(app);
  return since > 0 && now - since >= QUIET_DAYS * DAY;
}

/** Earliest interview date that is today or later, as a timestamp, or null. */
export function nextInterview(app: Pick<Application, "dates">, now = Date.now()): number | null {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  let best: number | null = null;
  for (const d of app.dates ?? []) {
    const t = time(d.date);
    if (!t || t < startOfToday.getTime()) continue;
    if (best === null || t < best) best = t;
  }
  return best;
}

/** Each word of the query has to appear somewhere in the application. */
export function matchesQuery(app: Application, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [app.company, app.role, app.location, app.comp, app.referral, app.notes]
    .filter(Boolean)
    .join(" \n ")
    .toLowerCase();
  return words.every(w => hay.includes(w));
}

export function filterApps(apps: Application[], f: PipelineFilters, now = Date.now()): Application[] {
  const cutoff = f.addedWithin === "any" ? 0 : now - WITHIN_DAYS[f.addedWithin] * DAY;
  return apps.filter(a => {
    if (f.statuses.length && !f.statuses.includes(a.status)) return false;
    if (f.hideClosed && CLOSED_STATUSES.includes(a.status) && !f.statuses.includes(a.status)) return false;
    if (cutoff && time(a.createdAt) < cutoff) return false;
    if (f.quietOnly && !isQuiet(a, now)) return false;
    return matchesQuery(a, f.query);
  });
}

export function sortApps(apps: Application[], key: SortKey, now = Date.now()): Application[] {
  const list = [...apps];
  const byNewest = (a: Application, b: Application) => time(b.createdAt) - time(a.createdAt);
  switch (key) {
    case "newest":
      return list.sort(byNewest);
    case "oldest":
      return list.sort((a, b) => time(a.createdAt) - time(b.createdAt));
    case "updated":
      return list.sort((a, b) => changed(b) - changed(a) || byNewest(a, b));
    case "company":
      return list.sort((a, b) => a.company.localeCompare(b.company, undefined, { sensitivity: "base" }) || byNewest(a, b));
    case "stage":
      return list.sort((a, b) => STAGE_RANK[b.status] - STAGE_RANK[a.status] || byNewest(a, b));
    case "next-interview":
      return list.sort((a, b) => {
        const na = nextInterview(a, now);
        const nb = nextInterview(b, now);
        if (na !== null && nb !== null) return na - nb;
        if (na !== null) return -1;
        if (nb !== null) return 1;
        return byNewest(a, b);
      });
  }
}

export interface CompanyGroup {
  key: string;
  /** The name as written on the most recent application. */
  name: string;
  apps: Application[];
  lastAdded: number;
  active: number;
}

/** Groups applications by company, most recently active company first. */
export function groupByCompany(apps: Application[]): CompanyGroup[] {
  const map = new Map<string, CompanyGroup>();
  for (const a of apps) {
    const key = companyKey(a.company) || "(no company)";
    let g = map.get(key);
    if (!g) {
      g = { key, name: a.company.trim() || "(no company)", apps: [], lastAdded: 0, active: 0 };
      map.set(key, g);
    }
    g.apps.push(a);
    const t = time(a.createdAt);
    if (t >= g.lastAdded) {
      g.lastAdded = t;
      g.name = a.company.trim() || g.name;
    }
    if (!CLOSED_STATUSES.includes(a.status) && a.status !== "wishlist") g.active++;
  }
  return [...map.values()].sort((a, b) => b.lastAdded - a.lastAdded);
}

/** "today", "yesterday", "3d ago", "2w ago", or a short date for older ones. */
export function relativeDay(iso: string | undefined, now = Date.now()): string {
  const t = time(iso);
  if (!t) return "";
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const that = new Date(t);
  that.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - that.getTime()) / DAY);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  if (days < 35) return `${Math.floor(days / 7)}w ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: that.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

/** Short date like "Jan 6". */
export function shortDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export interface PipelineStats {
  total: number;
  active: number;
  addedThisWeek: number;
  interviewing: number;
  offers: number;
  /** Share of sent applications (not wishlist or withdrawn) that got any answer, rejections included. Null when none were sent. */
  responseRate: number | null;
}

export function pipelineStats(apps: Application[], now = Date.now()): PipelineStats {
  const weekAgo = now - 7 * DAY;
  const interviewStages: AppStatus[] = ["interview-scheduled", "technical-round", "system-design-round"];
  const sent = apps.filter(a => a.status !== "wishlist" && a.status !== "withdrawn");
  const answered = sent.filter(a => a.status !== "applied" && a.status !== "referred").length;
  return {
    total: apps.length,
    active: apps.filter(a => !CLOSED_STATUSES.includes(a.status) && a.status !== "wishlist").length,
    addedThisWeek: apps.filter(a => time(a.createdAt) >= weekAgo).length,
    interviewing: apps.filter(a => interviewStages.includes(a.status)).length,
    offers: apps.filter(a => a.status === "offer").length,
    responseRate: sent.length ? Math.round((answered / sent.length) * 100) : null,
  };
}
