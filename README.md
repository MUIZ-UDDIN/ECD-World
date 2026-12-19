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

## Desktop app — ECD World Manager (Staff + Owner modes)

Location: `desktop/` · Installer: `desktop/release/ECD World Manager Setup 2.3.0.exe` (Windows x64)

The login screen has two tabs: **Product manager** (staff account) and **Owner** (owner email/password).
Staff get shop operations; the Owner tab opens a focused **Pricing & profit** workspace where the
owner enters each product's buying rate and selling rate and sees profit/margin. Everything else the
owner needs (dashboard, orders, profit, expenses, credit, stock, team, activity, CSV exports) lives on
the online dashboard at `/owner`.

### Features

| Screen | What it does |
| --- | --- |
| **Record sale** | Counter (POS) entry: pick in-stock products, set quantity and unit price (products with price on request get a price at the counter), choose Cash / Card / Online transfer, optional walk-in customer/phone, complete sale → **stock is reduced immediately**, receipt shows the ECD reference, today's totals by payment method + recent shop sales list. Sales sync as `channel: "shop"` orders and appear on the owner dashboard. |
| **Orders** | Local cache of website orders + shop sales, live-refreshed. Channel filters (All / Website / Shop), status filter, item checklist to prepare, status dropdown (new → confirmed → packed → shipped → delivered / cancelled) which syncs back to the website and logs worker activity. |
| **Credit** | Udhaar / accounts receivable for companies, schools and regular customers. Create an account (name, contact, phone, address, notes), create a **credit invoice** by picking products and typing the agreed rate (goods go out, stock is reduced immediately, payment is not received), and **print the invoice slip** (shop header, customer, items, rate, totals, previous balance, total due, signature lines) through the Windows print dialog. Record full/partial payments (Cash / Card / Online transfer / Bank transfer) any time; balances update immediately. Works offline with queued ops; references become `ECD-CR-YYYY-NNNN` after sync. |
| **Expenses** | Record shop money-out: Tea & food, Transport, Bills & rent, Packaging & supplies, Owner withdrawal, Other — amount + note (e.g. 4 cups of tea, owner took rice). Shows today / this month totals and recent entries; pushes to the owner dashboard and reduces net profit. |
| **Products** | Search, **collection chips with product counts** (filter by collection), paginate, add/edit/delete. **Multiple photos**: the PC upload picker accepts **several images at once** (multi-select), each resized to WebP, reorder/make cover/remove, first is the website gallery cover. **Auto-SKU:** typing a new product name generates a unique serial SKU like `ECD-VTP-001` (editable, never overwrites existing SKUs). **Collections:** searchable, scrollable list with product counts; create your own collection inline and it is auto-selected; new collections sync to the website. Price/on-request, stock count + in/out toggle, published/featured flags. Cost prices are never shown. |
| **Pricing & profit (Owner tab)** | Owner-only table of every product with **Bought at (cost)** and **Sells at (price)** inputs, live **Profit / unit** and **Margin %**, stock, plus summary cards: stock value at cost, potential profit on stock, average margin. Saving pushes price + cost to the website. Cost prices are never sent to staff devices and staff cost changes are ignored server-side. |
| **Sidebar** | Staff: Record sale / Orders / Credit / Expenses / Products. Owner: Pricing & profit. Sync status, **Sync now**, **Sign out**. |

### Access

- Accounts are created by the owner on the online **Team** page (`/owner/team`): name, username and password.
- Staff desktop login = **username + password** verified by the website (`POST /api/staff/login`). There is no
  local PIN, no setup screen and **no Change PIN** option on the desktop — the worker receives their
  username/password from the owner.
- Owner desktop login = switch to the **Owner** tab and enter the owner email + password
  (`POST /api/owner/desktop-login`). It shares the owner escalating lockout with the website login and
  returns a 12-hour `owner-desktop` JWT kept in Electron main memory only. The renderer never receives
  any token; owner mode shows only Pricing & profit. Cost prices are stripped from all staff snapshots
  (`costPrice: null`) and the server preserves/ignores cost prices sent by staff sessions.
- **Session lifetime:** app opens at the login screen; minimizing keeps you signed in; closing and
  reopening requires signing in again. If the owner pauses or deletes a staff account, the app signs out
  automatically on the next heartbeat (every 20s). Owner mode skips the staff heartbeat (its token lasts
  12 hours; sign out / relaunch to clear it).
- Presence: a staff heartbeat updates `lastSeenAt`; the owner sees **Online / Offline**, last login and last
  seen on the Team page (online = seen within 75s).
- Main process enforces everything: every IPC handler requires a signed-in session, pricing edits require
  the Owner role, cost prices are stripped from staff product data, and the sync key never reaches the renderer.
- Sync URL and key are preconfigured in the build (no Settings screen on the shop PC).

### Offline-first sync

- `%APPDATA%/ECD World Manager/ecdworld.db` (SQLite) holds products, categories, the orders cache,
  credit accounts/invoices/payments cache and expense history.
- Editing a product or toggling stock sets a `dirty` flag; deletions queue in `pending_deletes`; order
  status changes queue in `pending_order_status`; completed counter sales queue in `pending_sales` (stock
  already reduced locally); new collections queue in `pending_categories`; expenses queue in
  `pending_expenses`; credit accounts, invoices and payments queue in their own pending tables (credit
  invoices reduce local stock immediately). Every action triggers a sync immediately.
- **Shop sales (`shopSales`):** the desktop sends each pending sale with a `clientId`; the server
  validates stock, creates an order with `channel: "shop"`, `clientRef` (idempotency), status
  `delivered`, decrements tracked product stock, logs `Shop sale ECD-…` activity under the worker and
  returns `saleResults`; desktop removes resolved pending sales from the queue.
- **New synced ledgers:** `newCategories` creates collections; `expenses` creates validated Expense rows
  (category whitelist, positive amount, worker from token); `creditAccounts` / `creditInvoices` /
  `creditPayments` are idempotent via `clientRef` (accounts resolve by id or clientRef), credit invoices
  validate stock, create `ECD-CR-YYYY-NNNN` references and decrement tracked stock; payments reduce the
  account balance. Results come back as `expenseResults` and `creditResults`; failed operations surface
  as a desktop toast and are replaced by the server snapshot on the next refresh.
- Syncs are **serialized in a queue** — if a sync is already running (launch/background), a save's
  sync runs right behind it instead of being dropped. Edits made while a sync is in flight are
  preserved when the snapshot is applied and pushed automatically in a follow-up pass (no data loss),
  including pending collections, expenses and credit rows.
- **Realtime watcher:** while signed in, main process pings `GET /api/sync/ping` every 2.5s
  (5s when backgrounded, immediate check on window focus). The endpoint returns a cheap revision
  fingerprint covering orders, products, categories, activity, expenses and the credit ledger. When the
  website revision differs (new order → stock decrement, owner update, etc.) or local edits are
  pending, the app runs a full sync right away and refreshes the open page.
- On launch and via **Sync now** it POSTs pending changes to `/api/sync`, receives the full product
  catalogue (owner mode includes cost prices; staff snapshots always return `costPrice: null`), plus
  categories, recent expenses and the credit ledger; server `orders` in the response are ignored.
- Offline: changes stay queued locally (`hasPendingChanges` makes the watcher retry); they are
  pushed within seconds of reconnecting.
- No WebSocket server is needed (Vercel Functions are short-lived and Neon has no push channel):
  the revision ping gives near-instant sync with zero extra hosting. Owner dashboards poll
  `/api/owner/revision` every 5s and soft-refresh themselves when data changes.
- Product photos: the desktop app uploads each selected photo to `/api/sync/upload` (sharp → WebP, stored
  in Postgres `UploadedImage`), served from `/api/images/[id]`; multi-select queues each upload with
  progress and appends them to the product's gallery in order.
- **Credit invoice printing:** the desktop renders the slip in a `.print-slip` panel; `Print slip` calls
  Electron's `webContents.print` and `@media print` CSS hides everything except the invoice slip.

### Online owner dashboard (`/owner`)

The owner can check the shop from any phone or browser — no install needed:

- **Login:** `/owner/login` with the owner email + password (scrypt hash stored in the database settings `owner:email` / `owner:credential`; session cookie, 30 days, rate limited).
- **Overview:** revenue, profit, active orders, stock alerts, revenue chart and payment-method breakdown
  (Cash / Card / Online transfer) for the chosen range - **Last 7 / 30 / 90 days, This month, All time or a
  custom From -> To range picked from a calendar popover** - plus recent orders, worker activity feed, top
  products, low stock. A second row shows **Shop expenses**, **Net profit after expenses** (revenue − cost −
  expenses) and **Credit outstanding** (unpaid credit invoices minus payments), each linking to its page.
  Custom ranges chart daily (<=31 days), weekly (<=183 days) or monthly.
- **Orders:** filter by status AND channel — **Website vs Shop** (pills on desktop, two brand-styled
  dropdowns on mobile), search, open an order (channel badge "Order came from"), change status and
  payment method (logged as "Owner"). CSV export adds a Channel column.
- **Stock:** category count chips (All + every collection with product count) filter the list
  (`?category=slug`, preserved across pagination/search); each product banner is clickable and opens a
  rounded detail popup (all corners rounded, multi-image gallery with thumbnails, stock/published/featured/
  sale pills, price, cost price, regular price, full wrapping SKU/slug, last updated, collections,
  description spanning the full width once duplicates are collapsed, and a "View on website" link).
  Opening the popup locks background scroll; Esc/backdrop closes and restores it.
- **Expenses (`/owner/expenses`):** range tabs (7d/30d/90d/month/all), total spent, biggest category,
  category breakdown chips, add form (category, amount, note) and deletable expense list with worker +
  timestamp, plus CSV export. Categories: Tea & food, Transport, Bills & rent, Packaging & supplies,
  Owner withdrawal, Other. Deducted from net profit on Overview.
- **Credit (`/owner/credit`):** accounts receivable (Udhaar) summary cards: Outstanding, Credit given,
  Payments received, Advance/overpaid. Search by company/contact/phone/invoice; each account card shows
  balance (Owes / Advance / Settled), totals and expandable invoices (reference, items, worker, total) and
  payments history. Record full/partial payments (Cash / Card / Online transfer / Bank transfer + note)
  directly from the dashboard; Export CSV gives account balances plus invoice and payment ledgers.
- **Team (`/owner/team`):** create desktop accounts (name + unique username + password min 8 chars).
  Each member card has **Edit** (change name/username; change password with the current password, or
  click **Reset password** inside the edit popup to set a new password twice without the current one),
  Pause/Activate, Delete (brand confirm dialog) and **View activity**. Cards show live **Online /
  Offline**, last login/seen, and per-member data: actions count, shop sales count + value.
  Deleting a member removes only the login — shop sales and activity stay (`staffId` + worker name on
  `Order`/`ActivityLog`) and the owner still sees all of it. Online = heartbeat within 75s.
- **Activity:** audit trail with filters (pills desktop, brand dropdown mobile): All activity / Orders
  / Payments / Top products / Worker activity / Low stock, plus an optional **member filter** from
  Team's "View activity" (`?member=<staffId>`, preserved across category filters, pagination and CSV
  export; "Show all team" resets it). CSV respects filter + member + adds Read column. Each
  entry has read/unread state (`ActivityLog.read`) with per-row toggle + delete, checkboxes with Select
  all, bulk Mark read / Mark unread, Delete selected, Delete all and a brand confirmation dialog.
  The header **notification bell** shows the unread count, opens a dropdown of the 5 latest activities
  with unread dots, a tick button on unread rows only (marks that notification as read — no "mark as
  unread" toggle in the bell), delete per item, Mark all read and See more; visiting the Activity
  page marks everything read (read/unread toggles and bulk actions stay on the Activity page).
  Dashboard insight cards are not repeated on Activity anymore.
- **Cursor pointer** on buttons/selects across the dashboard (base CSS rule) including the bell.
- **Overview cards fill their content and match row heights:** list cards are flex columns capped at
  24rem (Recent orders + Worker activity) / 20rem (Payment methods, Top products, Low stock). Grid
  rows stretch, so cards sharing a row (Revenue + Payment methods, Recent orders + Worker activity,
  Top products + Low stock) always have the **same height** even when one side is empty. Lists use
  `flex-1 min-h-0` + thin inner scroll so they fill the card to the bottom border and only scroll
  when content overflows — no 3-item cap, no dead space, and empty-state text centers in the card.
  "All orders" / "All" links open the full lists.
- **Fast navigation:** every dashboard route has an instant loading skeleton (`loading.tsx`) so
  client-side tab switches paint the skeleton immediately (~40ms URL change, then warm content ~0.3–0.7s).
  The header bell loads inside `<Suspense>` instead of blocking the page; dashboard queries run in
  parallel (range orders, recent orders, products, activity, active count), Orders/Activity fetch
  count + page together, and Team stats are grouped in one round trip (no per-staff queries).
  **Prefetch is disabled on all owner links** (nav tabs, status/channel/range/activity filters,
  pagination, list rows) — Next was prefetching dozens of filtered URLs per page load, creating a
  serverless + DB stampede; the loading skeleton already gives instant feedback on click.
  Production functions run in `sin1` next to the Neon database (`vercel.json`). `favicon.ico` is
  present (no console 404).
- **Floating pill navigation** with 7 tabs (Overview / Orders / Stock / Credit / Expenses / Team /
  Activity) — stacked icons+labels on mobile (all 7 fit inside the pill), pills on desktop
  (`sm:max-w-none`).
- **Pagination everywhere:** shared `OwnerPager` (same style as Stock) with **Prev / page numbers /
  Next** and *Showing X–Y of Z* on Stock (20/page), Orders (10/page), Activity (20/page) and Expenses
  (25/page). Page links keep the active filters, channel, category, search, range, activity category and
  member filter; changing a filter resets to page 1.
- **CSV export:** Export menu on Overview lets you pick the report (summary, revenue by period, orders,
  payment methods, top products, stock, expenses, credit ledger, activity), choose **Current range or
  Custom From -> To dates** and Download CSV. Export CSV buttons on Orders (respects status/search), Stock
  (respects search), Expenses, Credit and Activity. Summary export includes expenses, net profit and
  credit outstanding. Served by `GET /api/owner/export?type=...&range=...&from=...&to=...&status=...&q=...`
  (session-gated, UTF-8 BOM for Excel).
- **Installable:** `app/manifest.ts` + icons - on a phone use "Add to Home Screen" to get an app icon and full-screen PWA.
- **Live:** an open dashboard keeps itself fresh - it polls `/api/owner/revision` every 5s (paused while
  typing) and soft-refreshes when orders, stock, payments, expenses, credit or activity change,
  including the bell badge and its recent-activity list.

**Worker attribution:** every desktop request presents its session JWT in `X-Staff-Token` — a staff
token for Product manager mode or the separate `owner-desktop` token for Owner mode. The server derives
the worker name and `staffId` from that verified token (ignoring any worker/staffId fields in the body;
owner actions are written as `Owner` with no staffId) and writes an `ActivityLog` row such as
`Rashid — Updated "Pink Tower" — stock 20 → 18`, `Expense · Tea & food · PKR 250 · …`,
`Credit invoice ECD-CR-2026-0001 · …` or `Payment received · …`.

### Build the installer

```bash
cd desktop
npm install
# optional: embed the default sync key so the client doesn't have to paste it
# PowerShell: $env:SYNC_KEY="..."; npm run dist
npm run dist        # → release/ECD World Manager Setup <version>.exe (currently 2.3.0)
npm run dev         # dev mode with hot reload
```

The installer is **not code-signed** (no certificate), so Windows SmartScreen shows
"More info → Run anyway" on first launch.

### Sync API (on the website)

Sync endpoints require **both** `Authorization: Bearer <SYNC_KEY>` and a verified session in
`X-Staff-Token`: an active staff JWT from `/api/staff/login` **or** the owner desktop JWT from
`/api/owner/desktop-login` (12h, Pricing & profit mode). The static key alone returns 401.
Identity (`worker` / `staffId`) always comes from the verified token — body values are ignored —
and payment methods can only be changed by the owner on the dashboard. Cost prices are returned in
snapshots only to the owner token; staff snapshots always contain `costPrice: null` and staff cost
changes are ignored/preserved server-side.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/sync` | Connectivity test → `{ ok, counts }` |
| `GET /api/sync/ping` | Realtime change detector → `{ revision, serverTime }` |
| `POST /api/sync` | Body `{ since, products[], newCategories[{slug,name,blurb}], deletedSlugs[], orderUpdates[{ id, status }], shopSales[{ clientId, items[{ slug, quantity, unitPrice }], paymentMethod, customerName?, phone?, notes? }], expenses[{ clientRef, category, description, amount, createdAt }], creditAccounts[{ clientRef, name, contactName?, phone?, address?, notes? }], creditInvoices[{ clientRef, accountRef, items[{ slug, quantity, unitPrice }], notes? }], creditPayments[{ clientRef, accountRef, amount, method, note? }] }` → applies new collections; expenses (category whitelist, positive amount, worker from token); credit accounts, stock-validated credit invoices (`ECD-CR-YYYY-NNNN`, stock decrement) and payments (idempotent via `clientRef`); shop sales (stock-validated `channel: "shop"` orders); product upserts (auto-SKU fallback, staff cost ignored, owner cost accepted); deletions; status-only order updates. Returns `{ serverTime, revision, products, categories, orders, settings, expenses, credit: { accounts, invoices, payments }, saleResults, expenseResults, creditResults }`. **`settings` is whitelisted to public storefront keys only** (announcement, freeDeliveryThreshold, email, phone, whatsappNumber) — never `owner:*`. |
| `POST /api/sync/upload` | multipart `file` (JPEG/PNG/WebP/AVIF/GIF only, ≤12 MB, 25 MP pixel cap) → sharp re-encodes to WebP → `{ url }`; errors are generic |
| `GET /api/images/[id]` | Serves an uploaded product photo (cuid-checked, safe MIME, nosniff, immutable cache) |
| `POST /api/staff/login` | Body `{ username, password }` → verifies `StaffUser` (scrypt; unknown usernames still pay scrypt time), escalating lockout (5→1 remaining messages, 6th locks 1 min, next wrong locks 30 min; 429 + `Retry-After`), sets `lastLoginAt`/`lastSeenAt`, returns `{ ok, token, staff }` with `Cache-Control: no-store` |
| `POST /api/owner/desktop-login` | Body `{ email, password }` → verifies the owner credentials, shares the owner LoginGuard with the website login, returns a 12-hour `owner-desktop` JWT (`{ ok, token, owner }`, `Cache-Control: no-store`, `noindex`); used only by the desktop Owner tab |
| `POST /api/staff/heartbeat` | Bearer staff token → updates `lastSeenAt`; 401 if account disabled/deleted or its `tokenVersion` changed (password change revokes sessions; desktop force signs out) |
| `POST /api/staff/logout` | Bearer staff token → clears `lastSeenAt` (offline immediately) |
| `GET /api/health` | Minimal liveness → `{ ok: true }` only (no counts, errors or infrastructure details) |

Owner-session (cookie) endpoint: `GET /api/owner/revision` → `{ revision }`, used by the open dashboard to auto-refresh.

### Security hardening (audit — 2026-12-17)

- **Data leak fixed:** the sync snapshot used to return every `Setting` row including the owner's
  scrypt credential hash and email; now only the 5 public storefront keys are ever returned.
- **Static key alone is useless:** `/api/sync` (GET/POST), `/api/sync/ping`, `/api/sync/upload` all
  require a valid `X-Staff-Token` JWT (active staff session or owner-desktop session) in addition to
  `SYNC_KEY`; identity is derived from the token, spoofed `worker`/`staffId` ignored, and desktop order
  updates cannot touch payment methods. Desktop v2.3.0 sends the token from Electron main memory only,
  never the renderer or storage; launch sync happens only after login.
- **Owner vs staff pricing boundary:** `/api/owner/desktop-login` issues a separate `owner-desktop`
  JWT (audience `owner-desktop-session`, its own derived secret, 12h, only after owner password +
  shared owner LoginGuard). `ownerPricing` IPC handlers require the Owner role; staff product snapshots
  always return `costPrice: null` and staff product pushes preserve the stored cost server-side.
- **Escalating login lockout (`LoginGuard` table, hashed IP+username keys, works across serverless
  instances):** attempts 1–5 reply “N of 6 attempts remaining.”; the **6th failure locks for 1 minute**;
  after that first lock, **any single wrong attempt locks for 30 minutes**; a successful sign-in clears
  the guard. Applies to owner login (form message) and staff login (API 401/429, shown in desktop
  login). Verified live including correct-password-blocked-while-locked. Public order API keeps its
  `RateLimit` budget of 10 requests / 10 min. `clientIp` prefers Vercel's signed-edge
  `x-vercel-forwarded-for`, then `x-forwarded-for` (which Vercel overwrites), then `x-real-ip`.
- **Sessions:** HS256 JWTs via `jose` with issuer + audience + distinct key derivation per context
  (`:owner-session` / `:staff-session` / `:owner-desktop-session`); secret must be configured
  (`OWNER_SESSION_SECRET` or `SYNC_KEY`, ≥16 chars) — no hard-coded fallback. Owner cookie is
  `HttpOnly`, `Secure` (production), `SameSite=Lax`, path `/`, 30 days. Staff tokens expire in 14 days;
  password change/edit bumps `tokenVersion` and invalidates existing desktop sessions; heartbeat
  rejects disabled users.
- **Password & login hygiene:** staff passwords min 8 chars (scrypt); unknown-username logins spend the
  same scrypt work as wrong passwords; auth endpoints are `Cache-Control: no-store`.
- **Input validation:** payment method whitelists on public orders + owner order update (invalid values
  dropped); order reference collision retried on unique conflict; credit invoice reference collision
  retried; expense categories/amounts and credit payment methods validated; uploads restricted to raster
  MIME types with pixel cap and WebP re-encode (SVG rejected, no raw error internals); image route serves
  whitelisted MIME with `nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`; sync payload
  arrays capped (500 products/deletions/updates, 100 collections, 200 sales/expenses/credit invoices, 300
  payments, 50 items per sale/invoice). Credit accounts, invoices, payments and expenses are idempotent
  via unique `clientRef`/`clientId`.
- **Headers (`next.config.ts`):** CSP (production; includes `script-src-attr 'none'`, `frame-src
  'none'`, `worker-src 'self'`, `manifest-src`, `media-src`, `object-src 'none'`,
  `upgrade-insecure-requests`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, `COOP`, HSTS, `poweredByHeader: false`, plus
  `X-Robots-Tag: noindex` on `/owner/*`, `/api/owner/*`, `/api/staff/*`, `/api/sync/*` and
  `Cache-Control: private, no-store, max-age=0` on `/owner/*`.
- **Electron hardening:** `contextIsolation`, `sandbox`, no `nodeIntegration`, renderer CSP meta,
  `will-navigate` allowlist (external links open in system browser), all permission requests denied;
  preload exposes no token, localStorage/sessionStorage empty (the only same-origin storage is the
  storefront cart/wishlist).
- **Verified live (v2.3.0):** static-key-only sync GET/POST/ping/upload → 401; forged staff token → 401;
  snapshot contains no owner keys; spoofed worker/staffId ignored & payment unchanged; staff snapshot
  `costPrice: null`, staff cost tamper ignored in DB while owner-desktop update set cost 200 → 250;
  auto-SKU `ECD-VTP-001`/`ECD-VUP-001`; two uploaded photos stored & re-encoded WebP; custom category,
  expense and credit account/invoice (`ECD-CR-2026-0001`, stock 10 → 8) + payment synced from desktop UI;
  invoice slip rendered with print button; owner dashboard 7-tab nav, category count chips/filter, expense
  add/delete, credit payment reduced balance, CSV exports; SVG upload 415; XSS probe rendered as text;
  logout → owner APIs 401; cookie flags HttpOnly/Secure/Lax; headers present; owner limiter locks; staff
  limiter blocks at 10; orders limiter blocks at 10; desktop v2.3.0 staff + owner modes verified.
- **Dependency audit:** desktop `npm audit --omit=dev` → 0 vulnerabilities; website runtime packages
  clean. `npm audit` reports 4 high advisories in Prisma CLI/config build tooling (`deepmerge-ts`,
  `effect`) — not reachable from runtime routes or untrusted input; fixing requires the Prisma 7 major
  upgrade (tracked). CSP keeps `'unsafe-inline'` for scripts/styles required by Next.js inline
  bootstrap/styles. **Install desktop v2.3.0.**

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
                         StaffUser (tokenVersion), LoginGuard, RateLimit, Expense, CreditAccount,
                         CreditInvoice (+ items), CreditPayment, ActivityLog, Setting, UploadedImage
  seed.mjs               catalogue + settings
src/
  app/
    (store)/             storefront (force-dynamic — the build never touches the DB)
    owner/               online owner dashboard (/owner/login, overview, orders, stock, credit,
                         expenses, team, activity)
    api/
      orders/            POST - create order, validate stock, decrement stock, log activity
      owner/export/      GET - session-gated CSV exports (summary, revenue, orders, payments, products, stock, expenses, credit, activity)
      owner/desktop-login/ POST - owner desktop JWT for Pricing & profit mode (shared LoginGuard)
      sync/              POST/GET - desktop sync (staff + owner token), products, categories,
                         sales, expenses, credit ledger + worker attribution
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
  src/renderer/          React UI (Sales, Orders, Products, Login)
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
- Security audit v8 (local e2e): static-key-only sync POST/ping/GET/upload all 401; forged staff token
  401; snapshot settings only 5 public keys (no owner credential/email); spoofed worker/staffId ignored
  (verified staff identity in ActivityLog, payment change rejected, status updated); SVG upload 415,
  PNG → WebP with nosniff; XSS probe inert; owner cookie HttpOnly/Secure/Lax and not JS-visible; CSP
  + XFO/nosniff/Referrer/Permissions/COOP/HSTS/X-Robots headers present; health `{ok:true}`; owner
  login locks after 6 failures (DB RateLimit); staff login limiter blocks at 10; orders limiter blocks
  at 10; logout → owner APIs 401; desktop v2.2.2 staff-token sync + shop sale tied to verified staff,
  renderer exposes no token, storage empty. Dashboard flex layout verified: cards fill to content
  (gap 21px padding) or cap 384px with list 335px scrollable; `/owner?range=7d` works.
- Dashboard polish v7 (local e2e, seeded 12 orders / 25 activity / 6 low-stock): all 5 dashboard lists
  fixed height with inner scroll (~3 rows visible, mobile + desktop); bell shows tick only on unread
  (3 ticks → one click → 2 ticks + badge 2, zero "Mark as unread" buttons); shared OwnerPager shows
  "Showing 1–10 of 12" on Orders → Next page 2 (2 rows, "Showing 11–12 of 12"), filter preserved in next
  href; Activity "Showing 1–20 of 25" → page 2 (5 rows, 21–25); member filter page 2 keeps `member=` +
  `page=2` ("Showing 21–22 of 22", 2 rows); Stock pager unchanged ("Showing 1–20 of 51"). Data cleaned.
- Owner v6 + desktop v2.2.1 (local e2e): Edit modal (3 password fields default; Reset password inside edit
  hides current → new/confirm; reset works; wrong current rejected; correct current + new works; name +
  username updated → login with new username works); Team stats show actions/shop sales/₨; View activity →
  `/owner/activity?member=<id>` filters to member, category link preserves member, Show all team returns to
  full activity; Delete login → Team empty but shop sale + activity remain visible and `?member=<id>` still
  filters by staffId; DB verified `staffId` on orders/activity. Desktop navbar at 1280px width 570,
  max-width none, all 5 tabs inside pill. Description duplicates collapsed to 1. Desktop v2.2.1 login
  Worker Two: heartbeat, shop sale + status update both carry `staffId` in Order/ActivityLog.
- Desktop v2.2.0 + owner v5 (local e2e): Team page create account @rashid (offline), API login + heartbeat →
  Team auto-refreshes Online, pause/activate; website order + shop sale seeded (Pink Tower stock 5 → 3);
  Orders page shows both channels, mobile channel dropdown → `?channel=shop`, CSV has Channel column,
  order detail shows "Order came from"; Activity insight cards removed, shop sale logged; stock modal
  corners all 24px, body scroll locked/restored, description full width (ratio 0.85 incl. padding),
  slug full with wrap; desktop staff login (wrong password rejected), heartbeat updates lastSeenAt,
  Sale recorded ECD-2026-0003 Card ₨1,000 → Pink stock 1, activity attributed to Rashid, Orders page
  Website/Shop filters, status new → packed pushed + logged, incoming website order ECD-2026-0004
  auto-appeared, sign out/reopen requires login. Test data cleaned (0 orders/activity/staff).
- Desktop v2.1.0 login/PIN flow (local e2e): fresh install opens directly at login (no setup screen, no PIN
  field, hint shown); empty name rejected; sign-in with name only works; Change PIN opens "Set a PIN" modal
  (no current PIN field), sets PIN, shows toast; minimize → restore keeps session on Products; sign out
  shows PIN field, wrong PIN rejected, new PIN works, name prefilled; reopening app requires login again.

## Open items

- Domain cutover (`ecdworld.com` DNS is on Cloudflare) still pending.
- Windows installer is unsigned — sign it if SmartScreen warnings matter to the client.
