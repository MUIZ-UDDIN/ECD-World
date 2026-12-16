# ECD World — storefront + desktop product manager

A rebuild of [ecdworld.com](https://ecdworld.com) — a Pakistan-based maker of Montessori /
early-childhood materials. It replaces the WordPress + WooCommerce site with:

1. **A Next.js storefront** (the public shop, live on Vercel + Neon Postgres)
2. **ECD World Manager** — a Windows desktop app (Electron) the owner uses to manage products,
   stock, orders and see sales/profit. Its data lives in a local SQLite file on the PC and syncs
   with the website automatically.

The website's old `/admin` has been removed — the desktop app is the only management surface.

## Stack

| Part | Stack |
| --- | --- |
| Website | Next.js 16.4 (App Router) · React 19 · TypeScript · Tailwind 4 · Prisma 6 + Neon Postgres · sharp |
| Desktop | Electron 45 · React 19 · Vite 8 · Tailwind 4 · **node:sqlite** (built into Node 24 — no native modules) · electron-builder (NSIS) |
| Sync | `POST /api/sync` with a shared `SYNC_KEY` (Bearer) |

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

## Desktop app — ECD World Manager

Location: `desktop/` · Installer: `desktop/release/ECD World Manager Setup 1.0.0.exe` (Windows x64, ~118 MB)

### Features

| Screen | What it does |
| --- | --- |
| **Dashboard** | Revenue, **profit** (needs cost price), active orders, stock alerts, 14-day revenue chart, top products, recent orders |
| **Products** | Search, paginate, add/edit/delete, price or *price on request*, **cost price**, stock count + in/out toggle, collections, published/featured flags, images (upload from PC → WebP, reorder, cover) |
| **Orders** | Pulled from the website; filter by status, search, open detail, change status (syncs back), WhatsApp the customer |
| **Settings** | Website URL, sync key (with show/hide), auto-sync, test connection, sync now, data folder, export backup |

### Roles & access

The app is split into two roles, each with its own PIN, set on first launch (4–8 digits, stored
hashed with scrypt on the PC, asked again every launch; 5 wrong attempts locks for a minute).

| | Owner | Product manager |
| --- | --- | --- |
| Dashboard (revenue, profit, stock alerts) | ✅ | — |
| Orders (view, update status + payment method) | ✅ | — |
| Stock (read-only list, cost prices) | ✅ | — |
| Products add / edit / delete / stock toggle / images | — (read-only) | ✅ |
| Settings, sync key, PINs, backup | ✅ | — |

The split is enforced in the Electron **main process**, not just hidden in the UI: the manager
session's calls to dashboard, orders and settings are rejected, the sync key is masked, and cost
prices are stripped from the manager's product data (the existing cost is preserved when the
manager saves). The owner's Stock page has no edit controls.

### Offline-first sync

- Products, categories and orders are stored in `%APPDATA%/ecd-world-manager/ecdworld.db` (SQLite).
- Editing a product sets a `dirty` flag; deletions and order updates carry status + payment. Every
  save / stock toggle / delete / order update is pushed immediately (`onSync` after the action).
- **Realtime watcher:** while the app is open, main process pings `GET /api/sync/ping` every 3s
  (6s when backgrounded, immediate check on window focus). The endpoint returns a cheap revision
  fingerprint (counts + latest timestamps of orders, products, categories, activity). When the
  website revision differs from the stored one - new website order, owner status/payment update,
  stock decrement - the app runs a full sync right away and refreshes the open page.
- On launch and via **Sync now** it POSTs pending changes to `/api/sync`, receives the full
  product catalogue + any orders changed since the last pull, and replaces its local mirror.
- Offline: changes stay queued locally (`hasPendingChanges` makes the watcher retry); they are
  pushed within seconds of reconnecting.
- No WebSocket server is needed (Vercel Functions are short-lived and Neon has no push channel):
  the revision ping gives near-instant sync with zero extra hosting. Open owner dashboards poll
  `/api/owner/revision` every 5s and soft-refresh themselves when data changes.
- The website is the source of truth for orders; the desktop app is the source of truth for
  products.
- Product photos: the desktop app uploads to `/api/sync/upload` (sharp → WebP, stored in Postgres
  `UploadedImage`), served from `/api/images/[id]`. No Blob/object storage needed.

### Online owner dashboard (`/owner`)

The owner can check the shop from any phone or browser — no install needed:

- **Login:** `/owner/login` with `OWNER_EMAIL` + `OWNER_PASSWORD` (session cookie, 30 days, rate limited).
- **Overview:** revenue, profit, active orders, stock alerts, revenue chart and payment-method breakdown
  (Cash / Card / Online transfer) for the chosen range - **Last 7 / 30 / 90 days, This month, All time or a
  custom From -> To range picked from a calendar popover** - plus recent orders, worker activity feed, top
  products, low stock. Custom ranges chart daily (<=31 days), weekly (<=183 days) or monthly.
- **Orders:** filter by status (pills on desktop, a brand-styled dropdown menu on mobile), search, open an
  order, change status and payment method (logged as "Owner").
- **Stock:** read-only list with stock levels and cost prices.
- **Activity:** full audit trail of every product edit/delete and order update from the desktop app, plus
  new website orders. The header **notification bell** shows the unseen count, opens a dropdown with the
  5 most recent activities and a **See more** button to the Activity page; opening it marks notifications
  seen (`owner:activitySeenAt` setting).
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
  src/renderer/          React UI (Dashboard, Products, Orders, Settings)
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

## Open items

- Domain cutover (`ecdworld.com` DNS is on Cloudflare) still pending.
- Windows installer is unsigned — sign it if SmartScreen warnings matter to the client.
