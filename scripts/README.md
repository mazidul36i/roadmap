# Notes migration (one-time)

The app now stores each note as its own document at `users/{uid}/notes/{noteId}`
instead of an array inside `users/{uid}`, so the main document stays far below
Firestore's 1 MB limit. Existing notes must be moved **before** the new app version goes live.
If the new app finds notes that haven't been moved, it stops with an error and saves nothing.

## Steps

1. **Close every open tab of the app.** The old version rewrites the whole `users/{uid}`
   document, notes included, on every change.

2. **Deploy the new rules** (they allow `users/{uid}/notes` and add Storage rules for images):

   ```bash
   npx firebase-tools deploy --only firestore:rules,storage --project gs-interview-prep
   ```

3. **Sign in for the script** (one of):

   ```bash
   gcloud auth application-default login
   # or
   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
   ```

4. **Install the admin SDK** (it lives in the functions package):

   ```bash
   npm --prefix functions install
   ```

5. **Dry run** — shows what would happen, changes nothing:

   ```bash
   node scripts/migrate-notes.mjs --project gs-interview-prep
   ```

6. **Migrate:**

   ```bash
   node scripts/migrate-notes.mjs --project gs-interview-prep --apply
   ```

   Every user should print `[migrated]` or `[skip]`. Re-running is safe.

7. Merge the PR so the new app deploys.

## Safety

- Notes are copied and read back before anything is removed.
- The original array is saved to `users/{uid}/backups/notes-pre-collection`.
- The `notes` field is removed in a transaction that aborts if the array changed meanwhile.
- `--user <uid>` limits the run to one account, useful for trying it on yours first.
