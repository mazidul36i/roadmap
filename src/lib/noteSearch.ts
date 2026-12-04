import type { Note } from "@app-types/index";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Plain text of a note's HTML, with a space wherever a block or line break was. */
export function htmlToText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<(br|\/p|\/h\d|\/li|\/td|\/th|\/tr|\/pre|\/blockquote|\/div)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
      if (code[0] === "#") {
        const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : match;
      }
      return ENTITIES[code.toLowerCase()] ?? match;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Lower-cased words of a query. A note must contain all of them. */
export function searchTerms(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Notes whose title, tags or text contain every term (in any order).
 * `plainText` maps note id → htmlToText(content), so HTML tags never match.
 */
export function searchNotes(notes: Note[], terms: string[], plainText: Map<string, string>): Note[] {
  if (terms.length === 0) return notes;
  return notes.filter(n => {
    const haystack = [n.title, ...n.tags, plainText.get(n.id) ?? htmlToText(n.content)].join(" ").toLowerCase();
    return terms.every(t => haystack.includes(t));
  });
}
