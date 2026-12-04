import { collection, doc, getDocs, writeBatch, type Firestore } from "firebase/firestore";
import type { Note } from "@app-types/index";
import { sortNotes, type NoteSyncPlan } from "@lib/notes";

/** Firestore allows 500 writes per batch; stay well under it (and under the 10 MB request cap). */
const BATCH_SIZE = 100;

export async function loadNotes(db: Firestore, userId: string): Promise<Note[]> {
  const snap = await getDocs(collection(db, "users", userId, "notes"));
  return sortNotes(snap.docs.map(d => ({ ...(d.data() as Note), id: d.id })));
}

export async function writeNoteChanges(db: Firestore, userId: string, plan: NoteSyncPlan): Promise<void> {
  const ops = [
    ...plan.upserts.map(note => ({ id: note.id, note })),
    ...plan.deletes.map(id => ({ id, note: null })),
  ];
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + BATCH_SIZE)) {
      const ref = doc(db, "users", userId, "notes", op.id);
      if (op.note) batch.set(ref, op.note);
      else batch.delete(ref);
    }
    await batch.commit();
  }
}
