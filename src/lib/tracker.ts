import type { Application } from "@app-types/index";

/**
 * Turns what the user typed into a safe, openable URL.
 * Adds https:// when the scheme is missing and only allows http(s),
 * so a pasted "javascript:" or other scheme never becomes a link.
 */
export function normalizeUrl(raw: string | undefined | null): string {
  const s = (raw || "").trim();
  if (!s) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return "";
    return u.toString();
  } catch {
    return "";
  }
}

const STATUS_PAGE_IN_NOTES = /status\s*page\s*[-:–—]?\s*(https?:\/\/\S+|www\.\S+)/i;

/** The "Status Page - <link>" URL from older entries that kept it in Notes. */
export function trackerUrlFromNotes(notes: string | undefined | null): string {
  const m = (notes || "").match(STATUS_PAGE_IN_NOTES);
  if (!m) return "";
  // Drop trailing punctuation that is usually not part of the link.
  return normalizeUrl(m[1].replace(/[).,;\]]+$/, ""));
}

/** The link the Open tracker button uses: the saved field first, then Notes. */
export function trackerUrlFor(app: Pick<Application, "trackerUrl" | "notes">): string {
  return normalizeUrl(app.trackerUrl) || trackerUrlFromNotes(app.notes);
}
