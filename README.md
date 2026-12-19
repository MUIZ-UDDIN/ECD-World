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

Location: `desktop/` · Installer: `desktop/release/ECD World Manager Setup 2.7.0.exe` (Windows x64)

The login screen has two tabs: **Product manager** (staff account) and **Owner** (owner email/password).
Staff get shop operations; the Owner tab opens a focused **Pricing & profit** workspace where the
owner enters each product's buying rate and selling rate and sees profit/margin. Everything else the
owner needs (dashboard, orders, profit, expenses, credit, stock, team, activity, CSV exports) lives on
the online dashboard at `/owner`.

### Features

| Screen | What it does |
| --- | --- |
| **Record sale** | Counter (POS) entry: **Browse collections & products** — expandable collections (same grouped layout as dashboard Stock) listing in-stock products with stock badges; tap a product to add it to the sale. **Live search** (matching-only dropdown, auto-expands matching collections), set quantity and unit price (products with price on request get a price at the counter), choose Cash / Card / Online transfer, optional walk-in customer/phone, complete sale → **stock is reduced immediately**. The **Choose products** and **This sale** cards share the same fixed responsive height with internal scrolling; **Recent shop sales** has a fixed header with a scrollable list. Receipt shows the ECD reference, items and payment method with a **Print invoice** button; if printing was missed, every **Recent shop sales** row has its own **Print slip** button — both open a print preview (`.print-slip` receipt with shop header, reference, customer, items, rate/amount totals; **no signature lines**) with the **Close / Print receipt controls below the slip** plus a **printer selector** (Default printer or any installed printer). Printing sends the slip directly to the chosen/default printer (silent A4) so the OS dialog’s “does not support preview” message never appears. Today's totals by payment method. Sales sync as `channel: "shop"` orders and appear on the owner dashboard. |
| **Orders** | Local cache of website orders + shop sales, live-refreshed. Channel filters (All / Website / Shop), status filter, item checklist to prepare, status dropdown (new → confirmed → packed → shipped → delivered / cancelled) which syncs back to the website and logs worker activity. |
| **Credit** | Udhaar / accounts receivable for companies, schools and regular customers. **Layout:** active accounts column stretches to the bottom of the account header + **Record payment received** card; below them **Credit invoices** and **Payments received** are two **separate full-width cards** again (payments list shows method, note, worker, allocated product names or “advance”, date, amount). Create an account, create a **credit invoice** from products at agreed rates (goods out, stock reduced immediately, no payment received), and **print slips** with options to include **only unpaid products (still to repay)**, **paid products**, or both — each printed line shows its Status (Paid / Partial / Unpaid) and Due. The print options modal also lets you **untick individual products to leave them off the slip** and enter a **Discount on this slip** box (printed totals show discount, total after discount and adjusted balance; the ledger is not modified). **Print all slips** (button on the Credit invoices card) opens the same options for every invoice of the account together and produces a **Credit statement** (all invoice items grouped with invoice refs, payments received table, totals/discount). All print previews keep the **Close / Print slip buttons and printer selector below the slip**, print silently to the chosen/default printer (no OS preview error), and omit Customer / ECD signature lines. **Payment method is a searchable dropdown** (Cash / Card / Online transfer / Bank transfer by default) with a **trash icon** on each method and an **Add “… ” as new method** option when the typed name doesn’t match — changes sync with the dashboard; past payments keep their label. **Payments can settle specific product lines** (tick one or more products, or leave unticked for oldest-first); extra money settles other unpaid lines oldest-first and only true overpayment becomes advance. Partial/paid states show on every product line and payment history shows which products each payment covered. **Remove account** hides ended contracts from active lists (invoices/payment history stay saved and can be restored by the owner). Works offline with idempotent queues (`ECD-CR-YYYY-NNNN`). |
| **Expenses** | One full-width **Add expense** card on top (no separate categories card): category is a **searchable dropdown** with a **trash icon** on every category to remove it, entry counts, and an inline **Add “… ” as new category** option when the typed name doesn’t match (past expenses keep their labels; changes sync). Amount, description and Save expense sit in one responsive row; the **Expenses** list (live search, category filter chips with counts, Tea & food, Transport, Bills & rent, Packaging & supplies, Owner withdrawal, Other) is the second row full width; today / month totals and pending-sync count. |
| **Products** | **Combined “Browse collections & products” browser** (same pattern as dashboard Stock, no separate table or filter chips): every collection expands to show its real product rows (image, name, SKU/slug, price, stock badge, published/draft, waiting-to-sync dot) with an inline **stock switch** and **Edit** button; a collection with no products is hidden and an Uncategorised group appears when needed. **Live search** (matching-only dropdown, collection names + products + SKUs) filters the browser and auto-expands matching collections. Add/edit/delete via the product modal. **Multiple photos**: PC upload picker accepts several images at once, progress, WebP, reorder/cover/remove. **Auto-SKU** from the product name (e.g. `ECD-VTP-001`), editable. **Collections:** searchable, scrollable list with counts; add your own collection inline; syncs to the website. Cost prices are never shown. |
| **Pricing & profit (Owner tab)** | Owner-only table of every product with **Bought at (cost)** and **Sells at (price)** inputs, live **Profit / unit** and **Margin %**, stock, plus summary cards: stock value at cost, potential profit on stock, average margin. Saving pushes price + cost to the website. Cost prices are never sent to staff devices and staff cost changes are ignored server-side. |
| **Sidebar** | Staff: Record sale / Orders / Credit / Expenses / Products. Owner: Pricing & profit. Sync status, **Sync now**, **Sign out**. |

### Access

- Accounts are created by the owner on the online **Team** page (`/owner/team`): name, username and password.
- Staff desktop login = **username + password** verified by the website (`POST /api/staff/login`). There is no
  local PIN, no setup screen and **no Change PIN** option on the desktop — the worker receives their
  username/password from the owner.
- **Owner desktop login = switch to the Owner tab** and enter the email + password of any active
  **Owner account** created on the online Team page (`POST /api/owner/desktop-login`). It shares the
  escalating lockout with the website login and returns a 12-hour `owner-desktop` JWT kept in Electron
  main memory only. The renderer never receives a token; Owner mode shows only Pricing & profit. Cost
  prices are stripped from all staff snapshots (`costPrice: null`) and the server preserves/ignores
  cost prices sent by staff sessions. Pausing or removing an owner account invalidates its web and
  desktop sessions on the next request.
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
  invoices reduce local stock immediately); credit payment method add/remove ops queue in
  `pending_credit_payment_methods` (synced as `newCreditPaymentMethods` / `removedCreditPaymentMethods`
  and replaced by the snapshot list). Every action triggers a sync immediately.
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

- **Login:** `/owner/login` with any active **Owner account** email + password (managed on the Team page; the original credential was migrated into the first OwnerUser). Session cookie, 30 days, escalating lockout.
- **Overview:** 4 headline cards — **Revenue**, **Net profit after expenses** (gross profit minus
  shop expenses, links to Expenses), **Credit outstanding** (links to Credit), and **Stock alerts** —
  plus revenue chart + payment methods, recent orders + worker activity, top products + low stock.
  Credit and Expenses each have their own dedicated pages (below). Range tabs: Last 7 / 30 / 90 days,
  This month, All time or custom From -> To. CSV exports include expenses, credit ledger and summary
  of expenses/net profit/credit.
- **Credit (`/owner/credit`):** dedicated page with **live search** — typing filters automatically
  after a short pause (no Search button). The suggestion dropdown opens only once you start typing
  and shows only matching results (“Matches · N”): accounts (contact, phone, balance) and invoice
  references (account, total, remaining/Paid). Clicking a suggestion or Enter applies it; arrow keys
  move; Escape closes; Clear resets instantly. CSV export. **Summary boxes sit above the search bar**
  (Outstanding / Credit given / Received), which sits above the accounts. Each active account shows Owes / Advance / Settled and totals; expand its
  **Invoices & payments** for every invoice product line with **Paid / Partial / Unpaid + amount due**
  and payment history (which products each payment covered). Inline **Record payment** has a
  **searchable payment-method dropdown** with the same management as expense categories: filter/search
  methods, **trash icon** on each method to remove it (at least one stays, past payments keep their
  label), and when the typed name doesn’t match an existing method an **Add “… ” as new method**
  option appears inline; methods are shared with the desktop Credit page. It also has optional
  product checkboxes so a customer can pay for specific products (extra settles other unpaid products
  oldest-first, true overpayment becomes advance). **Remove** hides ended accounts (history kept) into
  a collapsible **Removed accounts** list with **Restore**.
- **Expenses (`/owner/expenses`):** dedicated page with date-range tabs, **live search** — filters
  as you type (no Search button); its dropdown opens only once you type and lists only matching
  results (categories, recent notes, workers). The chosen date range is preserved in the URL while
  filtering. CSV export (search-aware), total/entry count, category breakdown chips, add-expense
  form with a **searchable category dropdown** that combines picking a category and managing them:
  search to filter, **trash icon** on every category to remove it (past expenses keep their labels,
  at least one category must remain), and if the typed name doesn’t match an existing category an
  **Add “… ” as new category** option appears inline. Paginated deletable list (20/page).
  Subtracted from net profit on Overview.
- **Orders:** filter by status AND channel — **Website vs Shop** (pills on desktop, two brand-styled
  dropdowns on mobile), **live search** (filters as you type; dropdown opens only while typing with
  matching order references, customers, phones and cities), open an order (channel badge "Order came
  from"), change status and payment method (logged as "Owner"). CSV export adds a Channel column.
- **Stock (combined collection browser):** **live search** by name/SKU/slug (filters as you type;
  dropdown with matching collections, product names and SKUs opens only while typing) + CSV export.
  The main
  **Browse collections & products** browser lists every collection with its product count; expanding a
  collection shows the actual product stock rows (image, name, SKU, price, cost, stock badge) — there is
  no duplicate separate list. Clicking any product row opens the rounded detail popup (multi-image
  gallery, stock/published/featured/sale pills, price, cost price, regular price, full wrapping
  SKU/slug, last updated, collections, description, "View on website" link). Opening the popup locks
  background scroll; Esc/backdrop closes and restores it. Search auto-expands matching collections; an
  Uncategorised group appears when needed.
- **Team (`/owner/team`):** one **Create account** card with a segmented **Product manager / Owner**
  toggle switches the form between the two account types (username for Product manager, email for
  Owner; no separate creation forms), with Name/Username/Password inputs aligned in one row and the
  username length rules shown in the hint below instead of under a single field. All accounts live in
  **one combined list** with a filter: **All accounts / Owners / Workers** (with counts and sorted
  active-first). Owner cards carry the **Owner** badge and sign-in details for the website dashboard
  + desktop Owner tab; you can edit name/email/password, pause, or remove (you cannot pause/remove
  the account you are signed in with or the last active owner; history is never deleted). Worker
  cards carry the **Worker** badge for the desktop Product manager app with **Edit** (name/username,
  password change with current password, or **Reset password** inside the edit popup), Pause/Activate,
  Delete, **View activity**; live **Online / Offline**, last login/seen, actions, shop sales count/value.
  Removing any owner or worker login keeps orders, shop sales, expenses, credit and activity history.
  Online = staff heartbeat within 75s. (Team cleanup: duplicated creation forms removed, middle-dot
  mojibake fixed.)
- **Search everywhere:** every dashboard search (Credit, Expenses, Orders, Stock) is a live combobox
  that filters automatically after typing; its dropdown stays closed on empty focus, opens only
  when you type, and lists **only matches** with keyboard navigation, click-to-apply, Escape and Clear.
  The storefront `/shop` filters panel has the same matching-only product suggestion dropdown, and the
  header search dialog already filters live with only matches once you type. Desktop applies the same
  live matcher to Credit accounts, credit-invoice product picker, Expenses, Products, collection
  picker, Record sale (collection browser search) and Owner Pricing (v2.7.0). **Smart dropdown
  placement:** custom dropdown panels (live search suggestions, Credit payment method picker,
  Expense category picker, order/activity filter menus) measure available space against the fixed
  bottom Owner navigation on open/scroll/resize — they open downward when there is room, otherwise
  flip upward (`bottom-full`), and cap their height to the visible space with internal scrolling so
  options are never hidden behind the floating navbar (works on mobile and desktop widths).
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
  Activity) — compact stacked icons+labels on mobile (all 7 fit inside the pill), pills on desktop.
  Credit and Expenses are dedicated pages again (not merged into Overview); `/owner/credit` and
  `/owner/expenses` render their pages.
- **Storefront collection explorer:** `/shop` shows collection counts and an expandable **Browse by
  collection** panel with each collection's products, prices and stock status (plus the existing
  category filter pills and shop links).
- **Pagination everywhere it is needed:** shared `OwnerPager` with **Prev / page numbers /
  Next** and *Showing X–Y of Z* on Orders (10/page), Activity (20/page) and Expenses (20/page). Page
  links keep the active filters, channel, search, range, activity category and member filter; changing
  a filter resets to page 1. Stock uses the expandable collection browser (all products grouped by
  collection, search filters inside).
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
npm run dist        # → release/ECD World Manager Setup <version>.exe (currently 2.7.0)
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
| `POST /api/sync` | Body `{ since, products[], newCategories[{slug,name,blurb}], deletedSlugs[], orderUpdates[{ id, status }], shopSales[{ clientId, items[{ slug, quantity, unitPrice }], paymentMethod, customerName?, phone?, notes? }], expenses[{ clientRef, category, description, amount, createdAt }], newExpenseCategories[{ name }], removedExpenseCategories[string], creditAccounts[{ clientRef, name, contactName?, phone?, address?, notes? }], creditInvoices[{ clientRef, accountRef, items[{ clientRef?, slug, quantity, unitPrice }], notes? }], creditPayments[{ clientRef, accountRef, amount, method, note?, itemRefs? }], creditAccountArchives[{ accountRef, archived }] }` → applies new collections and expense categories (new categories first, expenses next so pending expenses survive a same-sync category removal, removals last); expenses validated against active categories; credit accounts, stock-validated credit invoices (`ECD-CR-YYYY-NNNN`, per-item `clientRef` + stock decrement), payments allocated to specific product lines (by item id/clientRef, leftover spills to other unpaid lines oldest-first, true excess = advance), account archive/restore; shop sales; product upserts (auto-SKU fallback, staff cost ignored, owner cost accepted); deletions; status-only order updates. Returns `{ serverTime, revision, products, categories, orders, settings, expenses, expenseCategories, credit: { accounts (archived flag), invoices (items with id/clientRef/paidAmount/position), payments (allocations with item names) }, saleResults, expenseResults, creditResults }`. **`settings` is whitelisted to public storefront keys only** — never `owner:*`. |
| `POST /api/sync/upload` | multipart `file` (JPEG/PNG/WebP/AVIF/GIF only, ≤12 MB, 25 MP pixel cap) → sharp re-encodes to WebP → `{ url }`; errors are generic |
| `GET /api/images/[id]` | Serves an uploaded product photo (cuid-checked, safe MIME, nosniff, immutable cache) |
| `POST /api/staff/login` | Body `{ username, password }` → verifies `StaffUser` (scrypt; unknown usernames still pay scrypt time), escalating lockout (5→1 remaining messages, 6th locks 1 min, next wrong locks 30 min; 429 + `Retry-After`), sets `lastLoginAt`/`lastSeenAt`, returns `{ ok, token, staff }` with `Cache-Control: no-store` |
| `POST /api/owner/desktop-login` | Body `{ email, password }` → verifies an active **OwnerUser** account (scrypt; unknown/paused accounts pay scrypt time), shares the owner LoginGuard and records last login; returns a 12-hour `owner-desktop` JWT (`{ ok, token, owner }`, `Cache-Control: no-store`, `noindex`); desktop sync re-checks the OwnerUser is active with matching `tokenVersion` |
| `POST /api/staff/heartbeat` | Bearer staff token → updates `lastSeenAt`; 401 if account disabled/deleted or its `tokenVersion` changed (password change revokes sessions; desktop force signs out) |
| `POST /api/staff/logout` | Bearer staff token → clears `lastSeenAt` (offline immediately) |
| `GET /api/health` | Minimal liveness → `{ ok: true }` only (no counts, errors or infrastructure details) |

Owner-session (cookie) endpoint: `GET /api/owner/revision` → `{ revision }`, used by the open dashboard to auto-refresh.

### Security hardening (audit — 2026-12-17, updated 2026-12-19)

- **Data leak fixed:** the sync snapshot used to return every `Setting` row including the owner's
  scrypt credential hash and email; now only the 5 public storefront keys are ever returned.
- **Static key alone is useless:** `/api/sync` (GET/POST), `/api/sync/ping`, `/api/sync/upload` all
  require a valid `X-Staff-Token` JWT (active staff session or owner-desktop session) in addition to
  `SYNC_KEY`; identity is derived from the token, spoofed `worker`/`staffId` ignored, and desktop order
  updates cannot touch payment methods. Desktop v2.7.0 sends the token from Electron main memory only,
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
- **Owner user accounts (`OwnerUser`):** the fixed owner setting/env credential is migrated once into the
  first OwnerUser; owners manage all owner accounts on the Team page (create/edit/pause/remove, own
  email/password). Web owner sessions and desktop owner tokens carry the OwnerUser id + `tokenVersion`;
  every request checks the account is still active/version matches, so pausing/removing or a password
  change signs that owner out everywhere. Cannot pause/remove the signed-in account or the last active
  owner; removing an owner deletes only the login (orders, expenses, credit, activity remain).
- **Password & login hygiene:** staff passwords min 8 chars (scrypt); unknown-username logins spend the
  same scrypt work as wrong passwords; auth endpoints are `Cache-Control: no-store`.
- **Input validation:** payment method whitelists on public orders + owner order update (invalid values
  dropped); order reference collision retried on unique conflict; credit invoice reference collision
  retried; expense categories stored in `ExpenseCategory` (add/remove sync, at least one remains; expenses
  validated against active DB categories, category removal processed after pending expenses); amounts and
  credit payment methods validated; credit payments allocate only to items of the same account by id or
  clientRef inside a transaction with unique `clientRef` idempotency; uploads restricted to raster MIME
  types with pixel cap and WebP re-encode (SVG rejected, no raw error internals); image route serves
  whitelisted MIME with `nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`; sync payload
  arrays capped (500 products/deletions/updates, 100 collections, 50 expense categories, 200
  sales/expenses/credit invoices, 300 payments, 100 archives, 50 items per sale/invoice). Credit
  accounts, invoices, payments, archives and expenses are idempotent via unique `clientRef`/`clientId`.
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
- **Verified live (v2.7.0):** static-key-only sync GET/POST/ping/upload → 401; forged staff token → 401;
  snapshot contains no owner keys; spoofed worker/staffId ignored & payment unchanged; staff snapshot
  `costPrice: null`, staff cost tamper ignored while owner-desktop pricing updates cost/price; auto-SKU;
  two uploaded photos stored WebP; custom collection + expense category add/remove (expense validation
  before removal, removed category rejected for new entries); credit invoice items with `clientRef`,
  specific-product payment allocated only to the chosen product (100 to Product One, 0 to Product Two;
  spill-over to other unpaid products only when selected amount exceeds due), print options unpaid-only
  vs paid+unpaid with statuses/dues, Remove/Restore account; Credit (`/owner/credit`) and Expenses
  (`/owner/expenses`) are dedicated 7-tab pages with **live type-to-filter search** whose dropdowns
  open only while typing and list only matching results (“Matches · N”, no empty-focus “Recommended”
  panel; no Search button; clear resets, range preserved on expenses); credit summary boxes
  (Outstanding above; Credit given; Received) sit above the search bar on `/owner/credit`; Credit
  payment methods are manageable in both the dashboard and desktop Credit page (searchable dropdown,
  trash icon per method, inline Add when no exact match; defaults Cash / Card / Online transfer /
  Bank transfer; add/remove syncs, custom method accepted in payment recording and allocation, at
  least one method remains, past payments keep labels); Expenses combines category
  selection + management in one searchable dropdown (delete icon per category, inline Add “new
  category” when no exact match), range tabs, pager; Orders and Stock have the same live matching
  dropdown search; `/shop` has matching-only product suggestions; Overview keeps summary cards linking
  to Credit/Expenses; Team uses one **Create account** card with a Product manager / Owner toggle and
  one combined accounts list filtered by All accounts / Owners / Workers (Owner and Worker cards,
  edit/pause/remove, aligned Name/Username/Password inputs); Stock combines the “Browse collections &
  products” browser with the real clickable product stock rows (detail popup inside each expanded
  collection, no separate list); desktop Record sale uses a grouped collections browser, equal-height
  scrollable Choose products / This sale cards and a scrollable Recent shop sales list; desktop
  Credit stretches Active accounts to the bottom of the account header + Record payment card with
  Credit invoices and Payments received full width below; desktop Products uses the combined “Browse
  collections & products” browser (expandable collections with stock switch + edit, live search
  auto-expand, no separate table/chips); desktop Expenses has one full-width Add expense card with a
  searchable/removable/addable category dropdown (old categories card removed) and the Expenses list
  as the second full-width row; desktop Credit keeps Credit invoices and Payments received as two
  separate full-width cards below the top grid while keeping Print all slips/statement, per-product
  exclusion, discounts and all print options; desktop Record sale shows a Print invoice button on
  the receipt and a Print slip button on every Recent shop sales row; all desktop print previews
  show the slip first with Close/Print buttons and a printer list below it, use silent A4 print IPC
  (app:printers lists OS printers, app:print silent:true/deviceName) so no OS preview error appears,
  and omit Customer/ECD signature lines; dashboard dropdown panels (payment method picker, expense
  category picker, live search suggestions, order/activity filters) automatically open upward above
  the fixed bottom nav when space below is short, with height capped to visible space and
  touch/click-verified options (mobile 390×720 + desktop near-nav tests); website /shop expandable
  collection browser; mojibake fixed, create second owner → pause → remove tested, self pause/remove
  disabled; OwnerUser migration login works; CSV exports; SVG upload 415; XSS probe safe; cookie
  flags HttpOnly/Secure/Lax; headers; limiters; desktop v2.7.0 live search dropdowns on every desktop
  search box + staff and owner modes.
- **Dependency audit:** desktop `npm audit --omit=dev` → 0 vulnerabilities; website runtime packages
  clean. `npm audit` reports 4 high advisories in Prisma CLI/config build tooling (`deepmerge-ts`,
  `effect`) — not reachable from runtime routes or untrusted input; fixing requires the Prisma 7 major
  upgrade (tracked). CSP keeps `'unsafe-inline'` for scripts/styles required by Next.js inline
  bootstrap/styles. **Install desktop v2.7.0.**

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
                         StaffUser (tokenVersion), OwnerUser (email/password/active/tokenVersion),
                         LoginGuard, RateLimit, Expense, ExpenseCategory, CreditAccount (archived),
                         CreditInvoice (+ items clientRef/position/paidAmount),
                         CreditPayment (+ CreditPaymentAllocation), ActivityLog, Setting, UploadedImage
  seed.mjs               catalogue + settings
src/
  app/
    (store)/             storefront (force-dynamic — the build never touches the DB)
    owner/               online owner dashboard (/owner/login, overview, orders, stock browser,
                         credit, expenses, team, activity)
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
  src/renderer/          React UI (Sales, Orders, Credit, Expenses, Products, OwnerPricing, Login)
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
