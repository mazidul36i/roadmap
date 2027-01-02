# CLAUDE.md

Guidance for Claude Code working in this repository. The app is branded **Forge** in code and served at nextrole.mazidul.com.

## Commands

```bash
npm run dev     # Vite dev server at localhost:5173
npm test        # vitest (src/**/*.test.ts)
npm run build   # tsc + vite build -> dist/
```

CI (`.github/workflows`) runs `npm ci && npm test && npm run build` on every PR and deploys a Firebase preview channel. Merging to `main` deploys to production. Previews use the same Firebase project as production, so signing in there reads and writes real data.

## Stack

React 19 + TypeScript + Vite SPA, react-router-dom v7, Firebase Auth (email/password) and Firestore, radix-ui primitives, @dnd-kit, framer-motion, TipTap (notes editor), lucide icons. Styling is CSS modules plus design tokens in `src/styles/tokens.css`; `src/styles/legacy.css` still styles the older pages in `src/pages/`.

AI runs through one Firebase callable function in `functions/` (Anthropic SDK, model set in `functions/src/index.ts`). The request/response contract is `functions/src/contract.ts`, shared with the client as `@ai-contract`. Spend is capped per user per day (`AI_DAILY_CAP_USD`, default $1.50). AI features are gated by `state.aiEnabled`.

## Layout

| Folder | What lives there |
|---|---|
| `src/app` | Shell, routes (`routes.tsx`), nav (`nav.ts`), command palette, sign-out hook |
| `src/features/*` | Feature areas: today, learn, review, arcade, practice (problems, mocks, stories), session, profile, settings, copilot, game |
| `src/pages` | Older pages: career pipeline and detail pages (`DetailPages.tsx`), notes, campaign (`Roadmap.tsx`), journal, resources, DSA patterns |
| `src/ui` | Design-system primitives (`Button`, `Card`, `Dialog`, `Sheet`, `Menu`, `Field`...), exported from `@ui/index` |
| `src/content` | Built-in lessons and arcade data, lazy-loaded per track |
| `src/context` | `AppContext` (state and Firestore sync), auth, theme, toasts, confirm dialog; reducer slices in `context/slices` |
| `src/lib` | Pure logic (SRS, gamify, pipeline, dates, migrate) with unit tests beside it |

Path aliases (tsconfig and vite): `@app @ui @features @content @styles @components @context @data @lib @pages @app-types @ai-contract`.

## State and persistence

- All app data is one `AppState` (`src/types/index.ts`) in a `useReducer` (`context/rootReducer.ts`, actions in `context/actions.ts`).
- `AppContext` loads `users/{uid}` once, runs `migrate()` (`lib/migrate.ts`, `SCHEMA_VERSION`), then saves the whole document debounced (800 ms). Pending edits are flushed on tab hide, page close and sign-out (`flushSave`).
- Pages only `dispatch`; Firestore writes happen only in `AppContext`. Keep saved data backward compatible: add optional fields and handle them in `migrate()`.
- Firestore documents are capped at 1 MiB; Settings shows the current size.
- A few things live only in `localStorage`: the live study session, the live mock interview and its transcripts, the AI coach cache and the LeetCode problem cache.

## Conventions

- IDs come from `lib/id.ts`. For dates use `lib/dates.ts` (`localDateKey`), not `toISOString().slice(0, 10)`, which is UTC.
- Detail pages are wrapped in `Keyed` in `routes.tsx` so they remount per id. Debounced field saves use `lib/useDebouncedSave.ts`.
- Use `useConfirm()` and `useToast()`, never `window.confirm` or `alert`.
- The Sparkles icon is reserved for AI features. Avoid decorative gradients, glows and emoji in UI copy.
- New routes go in `app/routes.tsx` and, if they need a nav entry, `app/nav.ts`. Old paths stay in `LEGACY_REDIRECTS`.
