import { describe, expect, it } from "vitest";
import type { Note } from "@app-types/index";
import { findUnmigratedNotes, isEmptyPlan, planNoteSync, snapshotNotes, sortNotes } from "@lib/notes";

const note = (id: string, extra: Partial<Note> = {}): Note => ({
  id, title: `Note ${id}`, content: `<p>${id}</p>`, tags: [], updatedAt: "2026-12-01T10:00:00Z", ...extra,
});

describe("planNoteSync", () => {
  it("writes nothing when notes match what was saved", () => {
    const notes = [note("a"), note("b")];
    // New objects with equal content still count as unchanged.
    const plan = planNoteSync(snapshotNotes(notes), notes.map(n => ({ ...n })));
    expect(isEmptyPlan(plan)).toBe(true);
  });

  it("upserts new and edited notes and deletes removed ones", () => {
    const saved = snapshotNotes([note("a"), note("b"), note("c")]);
    const next = [note("a"), note("b", { title: "edited" }), note("d")];
    const plan = planNoteSync(saved, next);
    expect(plan.upserts.map(n => n.id).sort()).toEqual(["b", "d"]);
    expect(plan.deletes).toEqual(["c"]);
  });

  it("writes every note for a brand-new account", () => {
    const plan = planNoteSync(new Map(), [note("a"), note("b")]);
    expect(plan.upserts).toHaveLength(2);
    expect(plan.deletes).toEqual([]);
  });
});

describe("findUnmigratedNotes", () => {
  it("is empty once every legacy note is in the collection", () => {
    expect(findUnmigratedNotes([note("a"), note("b")], [note("b"), note("a")])).toEqual([]);
  });

  it("flags notes missing from the collection", () => {
    expect(findUnmigratedNotes([note("a"), note("b")], [note("a")]).map(n => n.id)).toEqual(["b"]);
  });

  it("flags legacy notes edited after the migration ran", () => {
    const legacy = [note("a", { updatedAt: "2026-12-05T00:00:00Z" })];
    const collection = [note("a", { updatedAt: "2026-12-01T00:00:00Z" })];
    expect(findUnmigratedNotes(legacy, collection)).toHaveLength(1);
  });

  it("ignores a stale legacy copy when the collection is newer", () => {
    const legacy = [note("a", { updatedAt: "2026-11-01T00:00:00Z" })];
    expect(findUnmigratedNotes(legacy, [note("a")])).toEqual([]);
  });
});

describe("sortNotes", () => {
  it("puts the newest note first, falling back to updatedAt", () => {
    const sorted = sortNotes([
      note("old", { createdAt: "2026-01-01" }),
      note("new", { createdAt: "2026-06-01" }),
      note("noCreated", { updatedAt: "2026-03-01" }),
    ]);
    expect(sorted.map(n => n.id)).toEqual(["new", "noCreated", "old"]);
  });
});
