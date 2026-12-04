# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

POS for a burger restaurant (The Burgers Brother, Arequipa, Peru). It runs on Cloudflare Pages + Pages Functions + D1. One deployment serves the public QR/delivery menu, the staff POS (Admin and Kitchen roles), inventory/kardex, cash register, attendance and BIXOLON thermal printing. UI text, commit messages and docs are in Spanish. Business time is America/Lima (`functions/business-calendar.js`).

## Commands

Use Node.js 24. Tests use the built-in `node:sqlite` and `node:test`.

- `npm ci`: install dependencies
- `npm run db:migrate:local` (once), then `npm run dev`: run `wrangler pages dev` locally. Requires `.dev.vars` with `STAFF_PASSWORD=...`.
- `npm test`: run all tests (`node --test`)
- `node --test tests/api-regression.test.js`: run one file
- `node --test --test-name-pattern="<regex>" tests/<file>.test.js`: run a single test
- `npm run build:pos`: Vite build of the React POS (`src/pos/main.jsx` → `public/pos-app/pos-app.{js,css}`). The output is committed and served as static files.
- `npm run build:seo`: regenerate the static SEO category pages (`public/hamburguesas/`, `alitas/`, `cocteles/`, `salchipapas/`, `delivery/`) and the sitemap from `public/catalog.js`
- `npm run build:assets`: rebuild `public/vendor/` (Tailwind CSS from `styles/tailwind.css`, lucide, qrcode). Run it after changing Tailwind classes in HTML. Commit the generated files.
- `npm run deploy`: runs build:seo + build:pos, then `wrangler pages deploy public`. Production also deploys from `main` via the GitHub integration.
- `npm run db:migrate:remote`: apply migrations to production D1. Run it before deploying code that depends on a new migration.

There is no linter or formatter configured.

## Architecture

### Backend (`functions/`)
- `functions/api/[[route]].js` is the only API handler. It is one `onRequest` with a long chain of `if (path === '/api/...' && method === ...)` branches. Add new endpoints there.
- Auth: `POST /api/session` sets an HMAC-signed `__Host-pos_session` cookie (8h) carrying the role `admin` or `chef`. The Admin password is the `STAFF_PASSWORD` secret. The chef password is stored as a PBKDF2 digest in the `pos_chef_access` table, and its digest is part of the token signature, so rotating it invalidates chef sessions. Routes are gated by position in the handler. Public routes come first: `/api/health`, `/api/session`, public `GET /api/catalog`, `/api/status` and `POST /api/orders`. Next come any-role routes (`/api/kitchen*`). Everything after the `role !== 'admin'` check is admin-only. Put new routes in the right section.
- `functions/pos-store.js` holds the D1 data layer: row↔object mapping (`orderToDbValues`/`dbRowToOrder`), shift logic, inventory deductions from recipes, kitchen queue, state snapshot and reports. `catalog-store.js` holds the editable product catalog stored in D1. It is seeded from `public/catalog.js`.
- Concurrency: the `pos_state` row has a `revision`. Staff GETs return it as an ETag and get 304 when unchanged. Writes do a compare-and-swap on the revision inside a `db.batch`, and a mismatch returns 409. Any write that mutates business state must bump the revision (`revisionBumpStatement` / `revisionCasStatement`).
- Prices are always recomputed server-side (`public/order-pricing.js#priceOrder`). Never trust client totals.
- `functions/_middleware.js` blocks scanner paths and adds security headers and `noindex` for `/api`, `/personal` and `/pos-app`.
- Schema lives in `migrations/NNNN_*.sql` (applied in order). Add a new numbered file. Never edit an applied one.

### Shared modules (`public/*.js`)
`catalog.js`, `order-pricing.js`, `preparation.js` (kitchen/bar stations), `bixolon.js`, `receipt-pdf.js` and similar are plain ES modules. They are imported by the browser and by the Functions (`../../public/...`) and tests, so keep them free of DOM and Node-only APIs unless guarded.

### Frontend: three layers in one SPA
- `public/index.html` (~8k lines, inline script) is both the public menu (`body[data-public-menu]`, hash routes `#mesa=N`, `#delivery=1`, `#recojo=1`) and the staff app host. It owns in-memory state, hash routing and API sync.
- Legacy staff shell: vanilla JS render functions returning HTML strings in `public/pos/*.js` (`shell.js` routes and RBAC nav, `views.js`, `admin-views.js`, `order-entry.js`). Styling uses `public/brand.css` under `body[data-staff-shell]`. These functions are unit-tested in `tests/pos-v2-ui.test.js`.
- React + Mantine POS (`src/pos/`): `index.html` dynamically imports `/pos-app/pos-app.js` and calls `mountMantinePos()`. It hides the legacy shell and sets `body[data-mantine-pos]`. The views live in `src/pos/views/`, state in `store/PosContext.jsx`, and API calls in `services/api.js`. **After editing `src/`, run `npm run build:pos`. The cache-busting `?v=` query in `index.html` also has to be bumped.**
- Staff login page: `public/personal/` (`login.js`). After login it redirects to the staff app.
- Public menu CSS must stay isolated from staff CSS. Scope selectors by the body attributes above.

### Tests
- `tests/api-regression.test.js` and `tests/shifts-and-history.test.js` call the real `onRequest` against an in-memory `node:sqlite` DB wrapped in a minimal D1 shim (`prepare/bind/first/all/run/batch`), with every migration applied. They also freeze `Date` via `t.mock.timers`, because business-day and Sunday-closure rules depend on Lima time. New D1 calls must stay within that shim's surface, or the shim needs to be extended.
- `tests/pos-v2-ui.test.js` tests the pure render/helper functions and also asserts on file contents of the HTML/CSS. Structural changes to `index.html` or `brand.css` can break it.

### Other
- `desktop/` holds Electron build output (an installer in `dist/`). There is no source in the repo.
- `docs/ux-ui/` contains design/architecture notes (Spanish). Parts may lag behind the code.
