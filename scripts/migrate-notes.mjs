#!/usr/bin/env node
/**
 * One-time migration: move notes from the `notes` array inside users/{uid}
 * into their own documents at users/{uid}/notes/{noteId}.
 *
 * Run it BEFORE merging/deploying the app version that reads the notes collection.
 * See scripts/README.md for the full steps.
 *
 *   node scripts/migrate-notes.mjs --project gs-interview-prep            # dry run, changes nothing
 *   node scripts/migrate-notes.mjs --project gs-interview-prep --apply    # does the migration
 *   node scripts/migrate-notes.mjs --project gs-interview-prep --apply --user <uid>   # one user only
 *
 * For each user that still has a `notes` array, with --apply:
 *   1. Copy every note to users/{uid}/notes/{id}. A note already in the collection
 *      is only overwritten if the array copy is newer (updatedAt).
 *   2. Read the collection back and check every note arrived. Stop for this user if not.
 *   3. Save the original array to users/{uid}/backups/notes-pre-collection.
 *   4. Only then remove the `notes` field from users/{uid}.
 * Re-running is safe: users without a `notes` field are skipped.
 *
 * Auth: Application Default Credentials. Either
 *   gcloud auth application-default login
 * or set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON key file.
 */
import { createRequire } from "node:module";

// firebase-admin is already a dependency of the Cloud Functions package.
const require = createRequire(new URL("../functions/package.json", import.meta.url));
let admin;
try {
  admin = require("firebase-admin");
} catch {
  console.error("firebase-admin not found. Run `npm --prefix functions install` first.");
  process.exit(1);
}

const args = process.argv.slice(2);
const argValue = name => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes("--apply");
const PROJECT = argValue("--project") ?? process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
const ONLY_USER = argValue("--user");
const BATCH_SIZE = 100;

if (!PROJECT) {
  console.error("Pass --project <firebase-project-id> (e.g. --project gs-interview-prep).");
  process.exit(1);
}

admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();
db.settings({ ignoreUndefinedProperties: true });
const { FieldValue } = admin.firestore;

/** Firestore rejects `undefined`; strip it so legacy notes copy cleanly. */
const clean = value => JSON.parse(JSON.stringify(value));

async function migrateUser(userRef) {
  const snap = await userRef.get();
  const data = snap.data() ?? {};
  if (!Array.isArray(data.notes)) {
    return { uid: userRef.id, status: "skip", detail: "no notes array (already migrated or never had notes)" };
  }

  const legacy = data.notes.filter(n => n && typeof n.id === "string" && n.id);
  const dropped = data.notes.length - legacy.length;
  const notesCol = userRef.collection("notes");
  const existing = new Map((await notesCol.get()).docs.map(d => [d.id, d.data()]));

  const toWrite = legacy.filter(n => {
    const current = existing.get(n.id);
    return !current || (n.updatedAt ?? "") > (current.updatedAt ?? "");
  });

  const summary = `${legacy.length} note(s) in array, ${existing.size} already in collection, ${toWrite.length} to copy` +
    (dropped ? `, ${dropped} malformed entr${dropped === 1 ? "y" : "ies"} without an id (kept in backup only)` : "");

  if (!APPLY) return { uid: userRef.id, status: "dry-run", detail: summary };

  // 1. Copy.
  for (let i = 0; i < toWrite.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const note of toWrite.slice(i, i + BATCH_SIZE)) batch.set(notesCol.doc(note.id), clean(note));
    await batch.commit();
  }

  // 2. Verify.
  const after = new Map((await notesCol.get()).docs.map(d => [d.id, d.data()]));
  const missing = legacy.filter(n => {
    const copy = after.get(n.id);
    return !copy || (copy.updatedAt ?? "") < (n.updatedAt ?? "");
  });
  if (missing.length > 0) {
    return { uid: userRef.id, status: "FAILED", detail: `${missing.length} note(s) missing after copy; main document left unchanged` };
  }

  // 3. Backup (kept if a backup already exists from an earlier run).
  const backupRef = userRef.collection("backups").doc("notes-pre-collection");
  if (!(await backupRef.get()).exists) {
    await backupRef.set({ savedAt: new Date().toISOString(), notes: clean(data.notes) });
  }

  // 4. Remove the array, but only if nobody changed it while we were copying.
  await db.runTransaction(async tx => {
    const fresh = await tx.get(userRef);
    const freshNotes = fresh.data()?.notes;
    if (JSON.stringify(freshNotes) !== JSON.stringify(data.notes)) {
      throw new Error("notes array changed during migration (is the app open?) — re-run the script");
    }
    tx.update(userRef, { notes: FieldValue.delete() });
  });

  return { uid: userRef.id, status: "migrated", detail: summary };
}

async function main() {
  console.log(`Project: ${PROJECT}`);
  console.log(APPLY ? "Mode: APPLY (writing changes)\n" : "Mode: dry run (no changes). Add --apply to migrate.\n");

  const userRefs = ONLY_USER ? [db.collection("users").doc(ONLY_USER)] : await db.collection("users").listDocuments();
  let failed = 0;
  for (const ref of userRefs) {
    try {
      const result = await migrateUser(ref);
      if (result.status === "FAILED") failed++;
      console.log(`[${result.status}] ${result.uid}: ${result.detail}`);
    } catch (error) {
      failed++;
      console.log(`[FAILED] ${ref.id}: ${error.message}`);
    }
  }
  console.log(`\nDone. ${userRefs.length} user(s) checked, ${failed} failed.`);
  process.exit(failed ? 1 : 0);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
