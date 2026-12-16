# ECD World — storefront + desktop product manager

A rebuild of [ecdworld.com](https://ecdworld.com) — a Pakistan-based maker of Montessori /
early-childhood materials. It replaces the WordPress + WooCommerce site with:

1. **A Next.js storefront** (the public shop, live on Vercel + Neon Postgres)
2. **ECD World Manager** — a Windows desktop app (Electron) the product manager uses to add products,
   edit stock and upload photos. Its data lives in a local SQLite file on the PC and syncs with the
   website automatically in real time.
3. **An online owner dashboard** (`/owner`) — sales, profit, orders, stock, payments, worker activity
   and CSV exports from any phone or browser; updates itself live.

The website's old `/admin` has been removed — the owner manages the shop from `/owner`, and the
desktop app is the product manager surface on the shop PC.

## Stack

| Part | Stack |
| --- | --- |
| Website | Next.js 16.4 (App Router) · React 19 · TypeScript · Tailwind 4 · Prisma 6 + Neon Postgres · sharp |
| Desktop | Electron 45 · React 19 · Vite 8 · Tailwind 4 · **node:sqlite** (built into Node 24 — no native modules) · electron-builder (NSIS) |
| Sync | `POST /api/sync` + `GET /api/sync/ping` revision watcher with shared `SYNC_KEY` (Bearer); owner dashboard live refresh via `/api/owner/revision` |

## Website — quick start

```bash
npm install
# .env: DATABASE_URL, DATABASE_URL_UNPOOLED, SYNC_KEY  (see Environment below)
npx prisma db push
npm run db:seed      # imports src/data/catalog.json → 51 products, categories, settings
npm run dev          # http://localhost:3000
```

## Environment

`.env` locally, and the same variables in Vercel → Settings → Environment Variables.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres **pooled** connection (Neon integration creates it) |
| `DATABASE_URL_UNPOOLED` | Postgres direct connection — used by `db push` / migrations |
| `SYNC_KEY` | Shared secret between the website and the desktop app. **Also required in Vercel for sync to work.** |
| `OWNER_EMAIL` / `OWNER_PASSWORD` | Optional env fallback for the owner login. Normally the credentials are stored hashed in the database (`owner:email` / `owner:credential` settings) — no Vercel env needed. |

Generate a key: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`

## Desktop app — ECD World Manager (Product Manager)

Location: `desktop/` · Installer: `desktop/release/ECD World Manager Setup 2.1.0.exe` (Windows x64, ~118 MB)

The desktop app is **Product Manager only**. Everything the owner needs (dashboard, orders, profit,
payments, stock overview, worker activity, CSV exports) lives on the online dashboard at `/owner`.

### Features

| Screen | What it does |
| --- | --- |
| **Products** | Search, paginate, add/edit/delete, price or *price on request*, stock count + in/out toggle, collections, published/featured flags, images (upload from PC → WebP, reorder, cover) |
| **Sidebar** | Sync status, **Sync now**, **Change PIN**, **Sign out**, and who is signed in |

### Access

- The app always opens straight to the **login screen** (no first-time setup screen). Enter your
  name and, once a PIN is set, your PIN. The name is sent with every sync (`worker`) so the owner's
  activity feed shows who added or changed each product.
- **PIN is optional at first:** if no PIN exists yet you can sign in with just your name, then set one
  from **Change PIN** in the sidebar (`ChangePinModal` shows "Set a PIN" and skips the current-PIN
  field). Once set, every sign-in asks for the PIN (4–8 digits, scrypt-hashed on the PC; 5 wrong
  attempts locks for a minute) and Change PIN requires the current PIN.
- **Session lifetime:** minimizing or losing focus keeps you signed in; closing and reopening the app
  requires signing in again (the session lives in main-process memory only).
- Main process enforces everything: every IPC handler requires a signed-in session, cost prices are
  stripped from product data (the existing cost is preserved when saving), and the sync key never
  reaches the renderer.
- The desktop app **no longer stores orders or customer data locally** — tables from older versions are
  dropped on first launch. Sync URL and key are preconfigured in the build, so there is no Settings
  screen on the shop PC.

### Offline-first sync

- Products and categories are stored in `%APPDATA%/ECD World Manager/ecdworld.db` (SQLite). No orders
  or customer data are stored on the shop PC.
- Editing a product or toggling stock sets a `dirty` flag; deletions are queued in `pending_deletes`.
  Every save / stock toggle / delete is pushed immediately (`onSync` after the action).
- Syncs are **serialized in a queue** — if a sync is already running (launch/background), a save's
  sync runs right behind it instead of being dropped. Edits made while a sync is in flight are
  preserved when the snapshot is applied and pushed automatically in a follow-up pass (no data loss).
- **Realtime watcher:** while signed in, main process pings `GET /api/sync/ping` every 2.5s
  (5s when backgrounded, immediate check on window focus). The endpoint returns a cheap revision
  fingerprint (counts + latest timestamps of orders, products, categories, activity). When the
  website revision differs (new order → stock decrement, owner update, etc.) or local edits are
  pending, the app runs a full sync right away and refreshes the open Products page.
- On launch and via **Sync now** it POSTs pending changes to `/api/sync`, receives the full product
  catalogue and replaces its local mirror (server `orders` in the response are ignored).
- Offline: changes stay queued locally (`hasPendingChanges` makes the watcher retry); they are
  pushed within seconds of reconnecting.
- No WebSocket server is needed (Vercel Functions are short-lived and Neon has no push channel):
  the revision ping gives near-instant sync with zero extra hosting. Owner dashboards poll
  `/api/owner/revision` every 5s and soft-refresh themselves when data changes.
- Product photos: the desktop app uploads to `/api/sync/upload` (sharp → WebP, stored in Postgres
  `UploadedImage`), served from `/api/images/[id]`. No Blob/object storage needed.

### Online owner dashboard (`/owner`)

The owner can check the shop from any phone or browser — no install needed:

- **Login:** `/owner/login` with the owner email + password (scrypt hash stored in the database settings `owner:email` / `owner:credential`; session cookie, 30 days, rate limited).
- **Overview:** revenue, profit, active orders, stock alerts, revenue chart and payment-method breakdown
  (Cash / Card / Online transfer) for the chosen range - **Last 7 / 30 / 90 days, This month, All time or a
  custom From -> To range picked from a calendar popover** - plus recent orders, worker activity feed, top
  products, low stock. Custom ranges chart daily (<=31 days), weekly (<=183 days) or monthly.
- **Orders:** filter by status (pills on desktop, a brand-styled dropdown menu on mobile), search, open an
  order, change status and payment method (logged as "Owner").
- **Stock:** read-only list; each product banner is clickable and opens a detail popup (image gallery,
  stock/published/featured/sale pills, price, cost price, regular price, SKU, slug, last updated,
  collections, short + full description, and a "View on website" link for published products).
- **Activity:** audit trail of every product edit/delete, order and payment update, plus three insight
  cards (Payment methods · last 30 days, Top products · last 30 days, Low stock). Filters (pills on
  desktop, brand dropdown on mobile): All activity / Orders / Payments / Top products / Worker activity
  / Low stock (CSV export respects the filter and includes a Read column). Each entry has read/unread
  state (`ActivityLog.read`) with per-row toggle + delete, checkboxes with Select all, bulk Mark
  read / Mark unread, Delete selected, Delete all and a brand confirmation dialog. The header
  **notification bell** shows the unread count, opens a dropdown of the 5 latest activities with
  unread dots, per-item read/unread + delete actions, Mark all read and a See more button; visiting
  the Activity page marks everything read.
- **Cursor pointer** on buttons/selects across the dashboard (base CSS rule) including the bell.
- **Floating pill navigation** (fixed bottom centre, PWA-safe area aware) on mobile and desktop.
- **CSV export:** Export menu on Overview lets you pick the report (summary, revenue by period, orders,
  payment methods, top products, stock, activity), choose **Current range or Custom From -> To dates** and
  Download CSV. Export CSV buttons on Orders (respects status/search), Stock (respects search) and Activity.
  Served by `GET /api/owner/export?type=...&range=...&from=...&to=...&status=...&q=...` (session-gated,
  UTF-8 BOM for Excel).
- **Installable:** `app/manifest.ts` + icons - on a phone use "Add to Home Screen" to get an app icon and full-screen PWA.
- **Live:** an open dashboard keeps itself fresh - it polls `/api/owner/revision` every 5s (paused while
  typing) and soft-refreshes when orders, stock, payments or activity change, including the bell badge
  and its recent-activity list.

**Worker attribution:** the product manager types their name when signing in on the desktop app. Every sync
sends it along (`worker` in the payload); the server diffs the product and writes an `ActivityLog` row such as
`Rashid — Updated "Pink Tower" — stock 20 → 18`.

### Build the installer

```bash
cd desktop
npm install
# optional: embed the default sync key so the client doesn't have to paste it
# PowerShell: $env:SYNC_KEY="..."; npm run dist
npm run dist        # → release/ECD World Manager Setup 1.0.0.exe
npm run dev         # dev mode with hot reload
```

The installer is **not code-signed** (no certificate), so Windows SmartScreen shows
"More info → Run anyway" on first launch.

### Sync API (on the website)

All endpoints require `Authorization: Bearer <SYNC_KEY>`.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/sync` | Connectivity test → `{ ok, counts }` |
| `GET /api/sync/ping` | Realtime change detector → `{ revision, serverTime }` |
| `POST /api/sync` | Body `{ since, worker, products[], deletedSlugs[], orderUpdates[{ id, status, paymentMethod }] }` → applies changes, writes `ActivityLog` rows (worker attribution + product diff), returns `{ serverTime, revision, products, categories, orders, settings }` |
| `POST /api/sync/upload` | multipart `file` → resized WebP stored in Postgres → `{ url }` |
| `GET /api/images/[id]` | Serves an uploaded product photo |

Owner-session (cookie) endpoint: `GET /api/owner/revision` → `{ revision }`, used by the open dashboard to auto-refresh.

## Ordering rules

- Checkout validates the form, `POST /api/orders` recalculates prices from the database,
  stores the order (`ECD-YYYY-NNNN`), then opens WhatsApp with that reference.
- **Stock:** if a product is out of stock (or a tracked stock count is lower than the quantity),
  the order is rejected with `409`; the storefront hides the add-to-cart button and shows
  *Out of stock*.
- Successful orders decrement tracked stock (`stock - qty`, `inStock = stock > 0`), which the
  desktop app pulls on its next realtime sync (within a few seconds).
- Statuses: `new → confirmed → packed → shipped → delivered`, or `cancelled`.

## Structure

```
prisma/
  schema.prisma          Product (+ costPrice, stock), Category, ProductImage, Order, OrderItem,
                         Setting, UploadedImage
  seed.mjs               catalogue + settings
src/
  app/
    (store)/             storefront (force-dynamic — the build never touches the DB)
    owner/               online owner dashboard (/owner/login, overview, orders, stock, activity)
    api/
      orders/            POST - create order, validate stock, decrement stock, log activity
      owner/export/      GET - session-gated CSV exports (summary, revenue, orders, payments, products, stock, activity)
      sync/              POST/GET - desktop sync + worker attribution
      sync/ping/         GET - revision fingerprint for the realtime watcher
      owner/revision/    GET - owner-session revision for live dashboard refresh
      sync/upload/       POST — product photo upload
      images/[id]/       GET — serve photo
      health/            GET — DB connectivity
    manifest.ts          PWA manifest for the owner dashboard
  components/owner/      owner dashboard UI
  components/            storefront components
  lib/                   catalog, catalog-db, cart, whatsapp, db, rate-limit,
                         owner-auth, owner-actions, owner-stats, owner-format
  proxy.ts               gates /owner/* behind the owner session cookie
desktop/
  src/main/              Electron main: db (node:sqlite), sync, IPC, window
  src/preload/           contextBridge API (window.ecd)
  src/shared/types.ts    shared types
  src/renderer/          React UI (Products, Setup/Login, Change PIN)
  resources/icon.png     app icon
```

## Deployment

1. Vercel project connected to this repo.
2. Env vars: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, **`SYNC_KEY`**. (`OWNER_EMAIL` / `OWNER_PASSWORD` are optional — the owner login lives hashed in the DB.)
3. `vercel.json` pins functions to `sin1` (matches the Neon database in Singapore).
4. Storefront routes are `force-dynamic`: Vercel builds in `iad1` while Neon is in `sin1`, so the
   build must not query the database.
5. After changing `SYNC_KEY` on Vercel, redeploy — the desktop app must use the same key.

## Verified

- Website: build passes without a database; `/admin` returns 404; storefront shows *Out of stock*
  and the order API rejects out-of-stock items; sync API tested (401 without key, 200 with key,
  push stock/cost, upload + serve image).
- Desktop (Electron e2e via Playwright): connect to server, sync 51 products, edit Pink Tower
  cost/stock → website updated, toggle out of stock → storefront shows *Out of stock*, create an
  order on the website → appears in desktop Orders, change status → website order updated.
- Role split (Electron e2e): first-run PIN setup → wrong PIN rejected → owner sees Dashboard,
  Orders, Stock (read-only, no add/edit/switch), Settings (PIN card); manager sees Products only,
  no cost column/cost field, dashboard/orders/settings IPC calls blocked and sync key not leaked,
  manager stock edit synced while cost price 1200 stayed intact; sign-out returns to login.
- Owner dashboard (local e2e): `/owner` redirects to login; wrong password rejected; overview shows
  revenue, payment breakdown, recent order and worker activity; order payment changed on web logged as
  Owner; activity feed lists `Rashid — stock 20 → 18`, website order and owner update; stock shows
  `18 left`; 0px horizontal overflow at 390px; nav fits all four tabs.
- Owner dashboard upgrades (local e2e): floating nav fixed 14px from bottom; date-range totals
  2,350 (30d) / 3,150 (90d) / 4,150 (all); payment split; bell unseen badge 1 → cleared on Activity →
  1 after new order; orders status dropdown on mobile (pills hidden) and pills on desktop; CSV exports
  summary/revenue/orders/payments/products/stock/activity all 200 with correct rows and filters; unauth 401.
- Owner dashboard v3 (local e2e): bell dropdown shows recent activities + See more → Activity and clears
  badge; custom From/To calendar range (weekly chart 800 only Oct 17–Dec 6, monthly for 250 days, reversed
  dates swap, missing date falls back to 30d); Export CSV custom dates download (`ecd-revenue-custom-...csv`
  with filtered rows, summary/payments/products/orders honour from/to); orders mobile filter is a branded
  listbox (0 native selects, 7 options, Delivered filters to 2 orders, 0px overflow).
- Packaged `win-unpacked` app launches cleanly (installer rebuilt as v1.1.0).
- Realtime sync (local e2e): `/api/sync/ping` 401 unauth, revision matches `POST /api/sync`; owner dashboard
  auto-refreshed 3.6s after a live order (revenue card + bell badge 1); desktop watcher (v1.2.0) pulled a
  website order automatically, pulled an owner status/payment change automatically, and showed the live
  sync toast for the manager role; 0 orders / 0 activity left behind.
- Desktop v2.0.0 — Product Manager only (local e2e): first-run single PIN + confirm (mismatch rejected →
  "PINs don't match."); name + PIN login (wrong PIN rejected); sidebar shows Product manager, Products,
  Signed in as Rashid, Sync now, Change PIN, Sign out and **no** Dashboard/Orders/Settings; local SQLite
  has only meta/categories/products/pending_deletes (no orders table); stock toggle pushed to the website;
  Change PIN flow (old PIN rejected, new PIN works, name prefilled after sign-out). Race test: toggle off →
  immediately on while a sync was in flight ended **in stock** on the website with both changes attributed
  to Rashid and local `dirty=0`. Production Vercel functions run in `sin1`: full sync ~260ms, ping ~600ms.
- Owner dashboard v4 (local e2e): payment empty-state text on Activity page; Activity insights cards
  (Payment methods / Top products / Low stock) populate from real order + stock sync + owner payment update;
  bell cursor pointer, 3 unread → Mark all read clears badge → mark one unread (badge 1) → delete via bell
  (rows 4→3, badge clears); filters Orders/Payments/Top products/Worker activity/Low stock return correct
  rows (mobile branded dropdown + desktop pills) and Export CSV carries `filter=`; checkboxes + bulk Mark
  unread + Delete selected + Delete all + single delete with brand confirm dialog; stock banner opens detail
  popup on mobile/desktop (z-index 60 above nav), Esc closes. Test data cleaned afterwards.
- Desktop v2.1.0 login/PIN flow (local e2e): fresh install opens directly at login (no setup screen, no PIN
  field, hint shown); empty name rejected; sign-in with name only works; Change PIN opens "Set a PIN" modal
  (no current PIN field), sets PIN, shows toast; minimize → restore keeps session on Products; sign out
  shows PIN field, wrong PIN rejected, new PIN works, name prefilled; reopening app requires login again.

## Open items

- Domain cutover (`ecdworld.com` DNS is on Cloudflare) still pending.
- Windows installer is unsigned — sign it if SmartScreen warnings matter to the client.
