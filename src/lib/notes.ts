import type { Note } from "@app-types/index";

/**
 * Pure helpers for storing notes as one Firestore document each
 * (users/{uid}/notes/{noteId}) instead of an array inside users/{uid}.
 *
 * Why: users/{uid} holds the whole app state and Firestore caps a document
 * at 1 MB. Long notes would eventually push it over and every save would fail.
 * Firestore I/O lives in notesStore.ts; everything here is testable without it.
 */

/** Serialized form of each note, keyed by id. Used to find what changed. */
export type NoteSnapshot = Map<string, string>;

export function snapshotNotes(notes: Note[]): NoteSnapshot {
  return new Map(notes.map(n => [n.id, JSON.stringify(n)]));
}

export interface NoteSyncPlan {
  upserts: Note[];
  deletes: string[];
}

/** Notes to write and ids to delete so Firestore matches `next`. */
export function planNoteSync(previous: NoteSnapshot, next: Note[]): NoteSyncPlan {
  const nextIds = new Set(next.map(n => n.id));
  return {
    upserts: next.filter(n => previous.get(n.id) !== JSON.stringify(n)),
    deletes: [...previous.keys()].filter(id => !nextIds.has(id)),
  };
}

export const isEmptyPlan = (plan: NoteSyncPlan) => plan.upserts.length === 0 && plan.deletes.length === 0;

/** Newest first, matching the order the reducer keeps (ADD_NOTE prepends). */
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => (b.createdAt ?? b.updatedAt).localeCompare(a.createdAt ?? a.updatedAt));
}

/**
 * Notes still in the legacy users/{uid}.notes array that the collection does not
 * have (or has an older copy of). Non-empty means the migration script has not
 * run (or the old app edited notes after it ran), and saving now would lose them.
 */
export function findUnmigratedNotes(legacy: Note[], collection: Note[]): Note[] {
  const byId = new Map(collection.map(n => [n.id, n]));
  return legacy.filter(n => {
    const current = byId.get(n.id);
    return !current || (n.updatedAt ?? "") > (current.updatedAt ?? "");
  });
}
