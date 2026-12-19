# Project log — Wishlist site (ECD World rebuild)

Newest first. One entry per working session.

---

## 2026-12-20 — Print preview controls below slip, silent printing with printer picker, no signature lines, separate Credit invoices/payments cards (v2.7.0)

- **Print preview layout:** new `desktop/src/renderer/src/components/PrintPreviewFooter.tsx` renders
  the controls **below** the `.print-slip` preview: printer `<select>` (Default printer + OS printer
  list), Close and Print buttons, and the note “The slip above is the print preview — exactly how it
  will look on paper.” Overlays in `Credit.tsx` (single invoice and all-slips statement) and
  `Sales.tsx` (receipt print and recent-sale print) now put the slip first and the footer after it.
- **Preview/print fix:** `app:print` IPC now uses Electron silent A4 printing
  (`silent: true, printBackground: true, pageSize: "A4"`, optional `deviceName` from the selected
  printer) instead of opening the OS print dialog that showed “This app doesn't support print
  preview”. New `app:printers` IPC calls `webContents.getPrintersAsync()` and returns
  `{ name, displayName }` (no `isDefault`; removed upstream in Electron 36+). Exposed via preload/shared
  `EcdApi.printers()` and `printPage({ printerName? })`; Credit/Sales print handlers pass the chosen
  printer, toast success/failure and no longer rely on the OS preview. The on-screen slip above the
  footer is the exact preview.
- **Signature lines removed:** deleted the `Customer signature` / `For ECD World` block from the
  Credit printable slip (single invoice + statement) and the Shop sale receipt slip; footer notes /
  thank-you text kept.
- **Desktop Credit cards separated again:** Credit invoices and Payments received are two separate
  full-width cards below the top Active accounts / Record payment grid (reverted the v2.6 merge);
  Credit invoices card keeps **Print all slips** + per-invoice **Print slip**, payments card shows
  method/note/worker/date/allocations/amount. All print options preserved: unpaid/paid toggles,
  per-product exclusion checklist, discount box, statement with payments table, single/all slips.
- **Verified locally (Electron e2e, temporary data cleaned):** `window.ecd.printers()` IPC returned
  3 OS printers (`OneNote (Desktop) - Protected`, `OneNote (Desktop)`, `Microsoft Print to PDF`);
  Credit cards: invoices rect top 864/bottom 1049, payments top 1065/bottom 1193 (both width 1039),
  `sameCard: false`, payments heading exists, invoices has Print all slips, payments shows “Cash ·
  V16 seed payment”; single slip + all-slips preview footer below slip (e.g. slip bottom 623 →
  footer top 631, buttons `["Close","Print slip"]`, printer options Default + 3 OS printers, no
  signature text in slip/overlay, options checklist + discount box still present); Sales receipt
  preview slip bottom 459 → footer top 467, buttons `["Close","Print receipt"]`, recent row Print
  slip reopens preview, no signature text; zero page/console errors. Final DB
  `[52,5,1,1,1,6,2,4,4]` (4 pre-existing real shop orders 0001–0004 untouched; temp V16 order
  ECD-2026-0005 and temp records cleaned).
- **Installer v2.7.0** built (`desktop/release/ECD World Manager Setup 2.7.0.exe`, 124.2 MB,
  SYNC_KEY embedded, asar contains preview footer text, `app:printers`, silent print); old 2.6.0
  installer removed. No website code changes this round.

---

## 2026-12-19 — Smart dropdown flip above floating nav, desktop Expense category dropdown, combined Credit card + Print all slips/discount, desktop sale printing (v2.6.0)

- **Dashboard smart dropdown placement:** new `src/components/owner/use-dropdown-placement.ts` hook
  (`rootRef`, `panelRef`, `placement: "down" | "up"`, `maxHeight`) measures trigger/panel against the
  fixed bottom `nav[aria-label="Owner"]` (reserves 8px gap; top boundary 8px), prefers **down** when
  the natural panel height fits, otherwise flips **up** (`bottom-full mb-1.5/2`) or uses the larger
  side, clamps panel `maxHeight` to available space with `overflow-y-auto`, and recalculates on
  resize/scroll while open (ignores inner panel scroll). Wired into `OwnerLiveSearch`,
  `CreditMethodPicker`, `ExpenseCategoryPicker`, `ActivityFilter`, `OrdersFilter`,
  `OrdersChannelFilter` (generic `useDropdownPlacement<HTMLUListElement>` for the filter lists).
  Local checks: mobile 390×720 near bottom nav — payment picker opened `bottom-full` at top 376 /
  bottom 554 vs navTop 654, expense picker top 215 / bottom 453 vs navTop 654, last option hit-test
  passes; desktop tall viewport opens down, short viewport opens up; live search caps height
  (`maxHeight 311px`) and fits above nav; option click works.
- **Desktop Expenses redesign:** new `ExpenseCategoryPicker` component (searchable trigger + dropdown
  with per-category trash icon, entry counts, inline `Add “…” as new category` when typed name has no
  exact match; 2–40 chars; errors from IPC). Removed the separate `Expense categories` card, old
  `<Select>`, `New category name…` input and add/remove handlers from `Expenses.tsx`; `Add expense`
  is now one full-width card (Category picker, Amount, What was it for?, Save expense in a
  `md:grid-cols-[14rem_9rem_1fr_auto]` row) and the Expenses list (live search, filter chips,
  scrollable list) is the second full-width row. `removeExpenseCategoryLocal` now always queues a
  remove op (same in-flight add/remove race fix as credit methods). Local Electron test: Add card
  and list card both width 1048 (x 268→1316), list top 431 > Add bottom 411; no old categories
  heading/input; 6 defaults with trash icons; add “V15 Snack” synced to server → selected; trash
  remove synced → fallback “Tea & food”; saved test expense appeared in list.
- **Desktop Credit combined card + print enhancements:** merged Credit invoices and Payments received
  into one full-width card — invoice list + compact `Payments received` sub-section showing payment
  method/note/worker/date, allocation product names (or “advance”), and total received. Added
  **Print all slips** button in the card header (`openPrintAllOptions`, target mode `"all"` with all
  account invoices + payments). `buildSlip` rewritten with `collectSlipItems`/`PrintTarget`
  (`invoice` | `all`), supports `excludedRefs` and `discount`: `SlipData` now carries mode, invoices,
  included subtotal, discount, net total, paid on included items, balance on slip, payments, account
  balance. Print options modal now includes: group toggles (default unpaid-only for single,
  paid+unpaid for all), a **Products on this slip** checklist to untick/remove individual products,
  and a **Discount on this slip (PKR)** box (printed only, ledger unchanged); preview disabled when
  no products selected. Printable slip renders “Credit statement” for all mode with invoice refs per
  item, a payments-received table (date, method, note/products, amount) for all mode, and summary
  rows: total printed items, discount (if >0), total after discount, paid to date, balance due on
  slip, account ledger balance. Local Electron test with 2 temp invoices (3 items, 1 seeded payment):
  single slip excluded “V15 Item B” and discount 50 → printed “Invoice total (printed items) ₨ 500 /
  Discount − ₨ 50 / Total after discount ₨ 450 / Paid to date ₨ 100 / Still to pay ₨ 350 / Account
  balance (ledger) ₨ 900”; all-slips modal listed all 3 items, preview had “Credit statement · 2
  invoices”, both refs, all items, payments section (Cash · V15 seed payment), discount 100 and
  totals.
- **Desktop Record sale printing:** added `PrintSale` data helpers from Order/PendingSale; receipt
  card now has a **Print invoice** button next to New sale; each **Recent shop sales** row has a
  **Print slip** button (`aria-label="Print slip for <reference>"`). Both open an in-app print
  preview overlay (`.print-slip`) with ECD World header, “Shop sale invoice”, reference, date,
  customer/phone, payment method, items with qty/rate/amount, subtotal/total, signature lines and
  Close / **Print receipt** (calls `window.ecd.printPage()`); Escape closes. Local Electron test
  created a temporary product + shop sale (`ECD-2026-0003`): receipt showed Print invoice, preview
  contained reference/customer/item/rate 120/Cash; recent row Print slip reopened the same preview.
- **Installer v2.6.0** built (`desktop/release/ECD World Manager Setup 2.6.0.exe`, 124.2 MB,
  SYNC_KEY embedded); old 2.5.0 installer removed. Local Electron e2e reported no page/console
  errors; cleanup left DB at `[52 products, 5 categories, 1 staff, 1 owner, 1 expense, 6 expense
  categories, 2 credit accounts, 4 payment methods, 2 orders]`.
- **Production verified live on `7ea6bb2` (`https://ecd-world.vercel.app`):** mobile 390×720 Credit
  payment picker near bottom nav opened **up** (`bottom-full`, panel top 376 / bottom 554 vs navTop
  654, trigger 560–591, max-height 543px, last option clickable; clicking “Online transfer” selected
  it); mobile Expenses category picker near bottom nav opened **up** (panel 215–453 vs navTop 654,
  trigger 459–490, 6 options, last option clickable; inline add “V15 Prod Cat” → selected → trash
  remove → fallback “Tea & food”, DB row created then removed); desktop 1280×1200 picker opened
  **down** (panel 563–741 below trigger bottom 557, navTop 1136); desktop 1280×760 near bottom
  opened **up** (panel 342–520 above trigger top 526, navTop 696); all `fitsAboveNav`/`withinTop`/
  option hit-tests true; console errors none. Final DB `[52,5,1,1,1,6,2,4,2]`, methods `Cash, Card,
  Online transfer, Bank transfer`, 6 default expense categories, zero V15 categories/guards left.

---

## 2026-12-19 — Credit payment methods (dashboard + desktop), Credit layout & summary order, desktop collection browsers for Record sale/Products, equal-height panels (v2.5.0)

- **Credit payment methods (data + sync):** new Prisma `CreditPaymentMethod` table (name PK, position,
  createdAt; `prisma db push` applied). New `src/lib/credit-payment-methods.ts`:
  `ensureCreditPaymentMethods` seeds defaults Cash / Card / Online transfer / Bank transfer,
  `getCreditPaymentMethods` / `getCreditPaymentMethodNames`, `addCreditPaymentMethod` (2–40 chars,
  case-insensitive duplicate check), `removeCreditPaymentMethod` (keeps at least one; past payments
  keep their method label), `pickCreditPaymentMethod(methods, raw)` canonical/fallback. Owner server
  actions `ownerAddCreditPaymentMethodAction` / `ownerRemoveCreditPaymentMethodAction`;
  `ownerRecordCreditPaymentAction` validates against active methods. Sync API snapshot now returns
  `creditPaymentMethods`, accepts `newCreditPaymentMethods` (processed before payments) and
  `removedCreditPaymentMethods` (processed after payments), and resolves payment methods against
  the active DB list.
- **Dashboard Credit page:** summary boxes **Outstanding / Credit given / Received** now sit above
  the live search bar (page-level boxes; panel no longer duplicates them in standalone mode);
  search stays above accounts. Record payment method `<select>` replaced by `CreditMethodPicker`
  (searchable dropdown, trash icon on every method, inline “Add “…” as new method” when no exact
  match, updates selected hidden input, refresh after add/remove; per-account aria-label).
- **Desktop Credit page:** replaced static select with `PaymentMethodPicker` component backed by new
  local SQLite tables `credit_payment_methods` / `pending_credit_payment_methods` (functions
  `listCreditPaymentMethods`, `addCreditPaymentMethodLocal`, `removeCreditPaymentMethodLocal`,
  `pendingCreditPaymentMethodOps`, `clearSentCreditPaymentMethodOps`), IPC `credit:paymentMethods`,
  `credit:addPaymentMethod`, `credit:removePaymentMethod`, preload + shared `EcdApi.credit` methods.
  `recordCreditPayment` validates against local methods (falls back to first). Sync pushes method
  add/remove ops and applies snapshot `creditPaymentMethods`; `hasPendingChanges` includes pending
  methods. Remove always queues a remove op so an in-flight add followed immediately by a remove
  still syncs the deletion. Layout: top grid left **Active accounts** card stretches (`flex`,
  `lg:items-stretch`) to the bottom of the right column (**account header card + Record payment
  received** card); **Credit invoices** and **Payments received** moved below the grid as full-width
  cards.
- **Desktop Record sale:** Choose products is now **Browse collections & products** grouped by
  collection (expandable controlled `<details>`, 5 groups collapsed by default, in-stock product rows
  add to cart) with live search auto-expanding matching groups. Choose products and This sale cards
  share `lg:h-[calc(100vh-16rem)] lg:min-h-[31rem] lg:max-h-[46rem]` with internal scrolling
  (mobile max-heights); cart/footer fixed. Recent shop sales card header fixed with scrollable
  `max-h-80 overflow-y-auto` list showing all orders (no 8-row cap). LiveSearch suggestions now include
  collection names and search matches collection names/slugs.
- **Desktop Products:** replaced filter chips + paginated table + separate expandable panel with one
  **Browse collections & products** browser matching dashboard Stock: expandable collection groups
  (controlled, hidden if empty, Uncategorised group when needed), real product rows (image, name,
  SKU/slug, price, published/draft, dirty dot, stock switch, Edit button opening ProductModal);
  live search suggestions include collections + products + SKUs; search auto-expands matching groups,
  clearing collapses; all products loaded via local API (`pageSize: 500`).
- **Verified locally (web Chromium + desktop Electron; real data untouched):** dashboard Credit
  boxes above search (values `₨ 350 / ₨ 2,730 / ₨ 2,380`, all box bottoms < search top < accounts),
  picker defaults 4, add “V14 Test Method” → selected/hidden value → trash delete → fallback Cash,
  DB back to 4 defaults; live search matches-only unchanged, console errors none. Desktop:
  Credit layout bounds (accounts `top 312/bottom 809` = payment card bottom 809; header top 312;
  invoices/payments width 1039 full width), method picker defaults/trash/add, custom “V14 Desk”
  synced to server, payment 100 recorded with method V14 Desk + 1 allocation, removed via trash and
  server returned to 4 defaults; temp method add/remove sync; Record sale 5 collapsed groups,
  matches-only search, auto-expanded 2 groups containing Pink Tower, cards equal height 563px
  before/after add, Recent shop sales `overflow-y: auto; max-height: 320px` with fixed header;
  Products 5 groups, old chips/table gone, search “toys” suggestions (collection + 3 products),
  auto-expanded groups with 6 stock switches + 6 Edit buttons, clear collapses, manual expand works,
  Edit modal opens/Escape closes; Expenses + Owner Pricing live search regressions pass; desktop
  page/console errors none; DB `[52,5,1,1,1,6,2,4]`.
- **Desktop installer v2.5.0** built (`desktop/release/ECD World Manager Setup 2.5.0.exe`, 124.2 MB,
  SYNC_KEY embedded, asar contains new collection browser + PaymentMethodPicker); old 2.4.1 installer
  removed.
- **Production verified live on `c8a9356` (`https://ecd-world.vercel.app`):** Credit summary boxes
  above search (`Outstanding ₨ 350`, `Credit given ₨ 2,730`, `Received ₨ 2,380`; each label once,
  box bottoms 262 < search top 327 < accounts list 389); payment method picker present
  (`Cash`, `Card`, `Online transfer`, `Bank transfer`; 4 trash icons; old select gone); added
  “V14 Prod Method” inline → selected + hidden value → trash-removed → fallback Cash, DB row created
  then deleted; live credit search still no dropdown on empty focus and matches-only; console errors
  none. Final DB `[52,5,1,1,1,6,2,4]`, payment methods the 4 defaults, real account `d j school nomal`
  active & untouched, zero V14 methods/guards left.

---

## 2026-12-19 — Expense category picker; unified Team accounts filter; matches-only live dropdowns across dashboard/shop/desktop (v2.4.1)

- **Expense category picker:** new `ExpenseCategoryPicker` server-action client combobox replaces the
  plain `<select>` + separate “Manage categories” details inside the add-expense form. It has a
  search box, list of categories each with a **trash icon** to remove (`ownerRemoveExpenseCategoryValueAction`,
  past expenses keep labels, last category protected), and an inline **Add “name” as new category**
  row when the typed text has no exact match (`ownerAddExpenseCategoryValueAction`). Selected category
  stays in a hidden `category` field; closing/opening keeps state in sync after `router.refresh()`.
- **Team single list + aligned create form:** new `TeamAccountsPanel` combines Owner and Worker cards
  into one sorted list with a filter (**All accounts / Owners / Workers** with counts, active first;
  owner card Edit/Pause/Remove with self/last-owner guards, worker card Edit/View activity/Pause/Delete
  plus online/last seen/actions/sales). `team/page.tsx` now shows `TeamAccountCreator` + one accounts
  panel (removed separate “Owner accounts” / “Product managers / workers” sections and old creation
  paths). `TeamAccountCreator` removed the inline username-rule text under Username and moved the
  3–24-character rule into the full-width hint paragraph below, so Name/Username/Password inputs align.
- **Search dropdowns only while typing, matches only:** `OwnerLiveSearch` now opens the dropdown only
  when the input has text (`focused && value.trim().length > 0`), shows **Matches · N** (no empty-focus
  “Recommended” panel), filters suggestions to only matching words, and guards server-prop echoes with a
  sent-values set (plus browser URL comparison) so live debounce navigation never overwrites typing or
  races on stale server props. Applied everywhere: Credit (account/contact/phone/invoice suggestions),
  Expenses (categories/notes/workers), Orders (new `getOwnerOrders().suggestions` refs/customers/phones/
  cities), Stock (new `getOwnerCategoryGroups().suggestions` collections/products/SKUs). Debounced URL
  filter, preserved params (range/status/channel), keyboard arrows/Enter/Escape, Clear.
- **Storefront `/shop` live search:** `shop-browser.tsx` search now has a matching-only product
  suggestion dropdown (opens only while typing; “Matches · N”; arrow keys/Enter/Escape; click applies
  name; Clear) while still filtering the grid live. Header `SearchDialog` already live-filtered only
  matches when typing (verified unchanged). Also updated shop-browser search bar to show a search icon.
- **Desktop live search (v2.4.1):** new `desktop/src/renderer/src/components/LiveSearch.tsx` combobox
  (search icon, Clear, dropdown opens only while typing, only matching options, Matches · N, keyboard nav,
  click applies). Wired into **all desktop search boxes**: Credit accounts, Credit invoice product
  picker, Expenses, Products, ProductModal collections, Record sale product picker, Owner Pricing.
  Product suggestions come from full product lists (Products loads up to 500 for suggestions); Expenses
  filter switched to word-based matching. No other desktop behavior changed.
- **Data restore:** default expense category **Tea & food** was missing from the local/shared DB at
  position 1 (existing real expense `woker` still referenced it); restored as `Tea & food` position 1
  → all 6 default categories present; no other real data changed.
- **Verified locally (Chromium + Electron, real data untouched):** expenses live search no dropdown on
  focus, matches-only on “Tea”; category picker search filters, trash icon present, add “V13 Test Cat”
  persisted, select, remove via trash persisted & fell back, cleaned; credit focus-empty no dropdown,
  “Matches” for “d j”, URL `?q=d+j`, ArrowDown+Enter selected `d j school nomal`, Clear; orders/stock
  dropdowns matched only; Team panel single filter list, filter Owners/Workers counts/rows switch,
  Name/Username/Password boxes same y/height, hint moved below, toggle created one Product manager
  (`v13pm`) and one Owner (`v13owner@example.com`) (slow local Neon refresh ~15s; cleaned), edit owner
  modal opens; shop `/shop` dropdown matched only “pink”, click applied, grid filtered; header search
  dialog hides Browse once typing; console errors none. Desktop Electron e2e: all 7 search inputs
  verified (no dropdown on empty focus, Matches heading, all options match typed words, click applies,
  Clear resets; owner pricing hint shows Cost, filtered `1 of 52 products`, clear `52 of 52`), owner
  login works, page/console errors none, DB counts `[52,5,1,1,1,6,2]`.
- **Desktop installer v2.4.1** built (`desktop/release/ECD World Manager Setup 2.4.1.exe`, unsigned,
  SYNC_KEY embedded in main); old 2.4.0 exe/blockmap removed; win-unpacked refreshed.
- **Production verified live on `2b847e3` (`https://ecd-world.vercel.app`):** Expenses live search
  (no dropdown on empty focus, “Matches” only for “Tea”, range preserved, clear) and category picker
  (6 defaults incl. Tea & food, search filters to Bills & rent, add “V13 Prod Cat” → selected →
  removed via trash icon, fallback to Tea & food, cleaned); Credit (no dropdown on empty focus,
  “Matches” only, URL `?q=d+j`, ArrowDown+Enter selected `d j school nomal`, clear); Orders and Stock
  live matching-only dropdowns; Team single panel (chips All accounts 2 / Owners 1 / Workers 1,
  filter swaps rows, old headings gone, aligned Name/Username/Password boxes, hint below), toggle
  created `v13prod` + `v13prod@example.com` (rows appeared, chips updated to 4/2/2; cleaned);
  `/shop` dropdown (no empty dropdown, only “pink” match, click applied); header search dialog shows
  Browse empty and only matches while typing; console errors none. Final DB: `[52,5,1,1,1,6,2]`,
  categories `1:Tea & food … 6:Other`, real accounts `d j school nomal` + `testing2`, expense `woker`
  20 intact, zero V13 test rows/owners/staff/guards.

---

## 2026-12-19 — Live search with suggestion dropdowns on Credit/Expenses; single Team create card with Product/Owner toggle

- **OwnerLiveSearch component:** reusable client combobox used by `/owner/credit` and
  `/owner/expenses`. Typing filters automatically after a 260ms debounce via `router.replace`
  (URL `q` updates, `page` resets, date params preserved; no Search button), shows a dropdown of
  **Recommended** matches on focus and **Close matches** while typing, supports arrow keys/Enter/Escape,
  click suggestion to apply, Clear button, pending spinner; guards against server prop overwriting text
  while the user keeps typing (`lastSentRef`).
- **Credit suggestions:** `getOwnerCredit` now returns suggestions for every account (name, contact,
  phone, balance/Owes/Settled) and every invoice reference (account + total + remaining/Paid); search
  live-filters accounts; clicking a suggestion updates q immediately.
- **Expense suggestions:** page builds suggestions from active expense categories (`Category`) plus
  visible recent descriptions (`category · worker · price`) and workers (`Recorded by`); live search
  preserves `range`/`from`/`to`; CSV export remains search-aware.
- **Team single creator:** new `TeamAccountCreator` — one **Create account** card with a segmented
  **Product manager / Owner** toggle; fields adapt (username vs email) and submit calls
  ownerCreateStaffAction or ownerCreateOwnerAccountAction. Old separate create forms hidden via
  `hideCreate` on OwnerAccountsManager & TeamManager (lists stay in Owner accounts and Product managers
  / workers groups). Hints/empty states updated.
- **Verified locally:** credit dropdown Recommended shows real account + invoice references, typing
  “d j” updated URL `?q=d+j` without Enter and filtered page, suggestion click set full account name,
  Clear reset; expenses typing “Tea” updated `?range=all&q=Tea` preserving range with suggestions,
  click/Clear worked; Team showed single Create account with Product manager/Owner tabs, no old
  "New owner account"/"New worker account" headings, created one temporary product manager and one
  temporary owner via toggle (both in DB), cleaned up; console errors none; real data untouched.
- **No desktop changes** — installer remains v2.4.0.

---

## 2026-12-19 — Restore dedicated Credit & Expenses pages; combine Stock collections with the product list

- **Dashboard layout revision:** owner request reversed the single-page consolidation. Overview again
  keeps only headline cards (Revenue, Net profit after expenses, Credit outstanding, Stock alerts — the
  last two link to their pages), chart/payment methods, recent orders/worker activity, top products/low
  stock. Removed both in-page panels and their extra queries.
- **Dedicated Credit page (`/owner/credit`):** search box + clear, CSV export, standalone
  `OwnerCreditPanel` (summary strip, active accounts with items Paid/Partial/Unpaid + due, inline
  payment with specific-product checkboxes, Remove/Restore removed accounts). Page rendered directly
  (no redirect).
- **Dedicated Expenses page (`/owner/expenses`):** date range tabs, search (category/note/worker),
  CSV (also supports q), total/count summary, add form, Manage categories, category breakdown, list
  with pagination (20/page), standalone panel. No redirect.
- **Nav:** restored 7-tab floating nav (Overview/Orders/Stock/Credit/Expenses/Team/Activity); verified
  all 7 fit on 390px mobile (364/364px).
- **Stock combined browser:** removed category chips, separate StockList and pagination; the
  “Browse collections & products” section is now the product list. Expanding a collection renders the
  full stock rows (image, SKU, price/cost, stock badge); clicking a product opens the existing full
  detail popup. Search filters collections (auto-expanded when searching), includes an Uncategorised
  group; 6 groups currently. Desktop Products / website /shop expanders unchanged.
- **Verified locally:** build/typecheck pass; browser e2e — Overview has no Credit/Expenses panels and
  summary cards link to /owner/credit & /owner/expenses; Credit page search + account/payment forms;
  Expenses add/search/delete; Stock combined expander + detail popup; mobile nav fit; console errors
  none; test expense cleaned up; real data untouched.
- **No desktop changes** — installer remains v2.4.0.

---

## 2026-12-19 — Product-level credit payments + print paid/unpaid selector, consolidated Overview, expandable collections, dynamic expense categories, owner accounts (v2.4.0)

- **Schema:** `OwnerUser` (migrated existing `owner:email`/`owner:credential` into first owner),
  `ExpenseCategory` (6 defaults seeded), `CreditAccount.archived/archivedAt`,
  `CreditInvoiceItem.clientRef/position/paidAmount`, `CreditPaymentAllocation`. Shared Neon pushed
  (`--accept-data-loss` only for new unique constraint on empty new columns; no data loss).
- **Credit upgrades:** payments can target specific product lines (`itemRefs` by item id/clientRef);
  selected lines are paid first, any excess settles other unpaid lines oldest-first, only overpayment
  becomes advance. Server `allocateCreditPayment` transaction; desktop offline mirrors allocation
  locally with per-item rows. Item statuses Paid/Partial/Unpaid + due shown on desktop, owner Overview
  and printed slip. Desktop Print slip now opens **print options** (include unpaid/partial products
  and/or paid products) before preview/print. Account **Remove** archives it from active lists (history
  kept; owner can Restore; desktop hides it). Legacy payments backfilled FIFO.
- **Consolidated dashboard:** removed Credit/Expenses tabs (nav back to 5 tabs); `/owner/credit` and
  `/owner/expenses` redirect to anchors on `/owner`. Overview now has 4 headline cards (Revenue, Net
  profit after expenses, Credit outstanding, Stock alerts) + in-page **Credit** panel (balances, item
  status/due, record payment with specific-product checkboxes, remove/restore) and **Expenses** panel
  (totals, add form, manage categories add/remove, deletable list).
- **Dynamic expense categories:** add/remove categories on desktop Expenses page (with **search bar**,
  category filter chips, counts, manage-categories card) and owner Overview. Offline queue
  `pending_expense_categories`; sync creates categories before expenses and removes after (pending
  expense for a just-removed category still saves).
- **Expandable collections/products:** desktop Products “Products by collection” accordion loads
  products per collection with stock/price + edit; owner Stock “Browse collections & products” details
  per collection with product list/stock; website `/shop` “Browse by collection” expandable panel with
  product links, price and stock.
- **Team fix + owner accounts:** fixed Team mojibake (`Â·`, `â€”`, etc.), labelled Worker accounts
  and counts correctly, and split Team into **Owner accounts** (create/edit/pause/remove independent
  of fixed credential; cannot pause/remove self or last active owner; history kept) and Product
  managers/workers. Owner web sessions + desktop owner tokens check OwnerUser active/tokenVersion each
  request.
- **Verified:** local API (specific-item payments/spill-over, category order, archive, owner login),
  browser (consolidated Overview, panels, item payment checkbox, remove/restore, old-route redirects,
  Team owner create/pause/remove, self buttons disabled, no mojibake, Stock + shop expanders) and
  Electron (specific item payment, unpaid-only slip hides paid line, paid+unpaid shows both, remove
  account, expense search/categories add-remove/save, expandable collection products). Test data
  cleaned; a real test account accidentally targeted by a test selector was fully reversed and its
  legacy payment backfilled (balance 1,350 = item dues 1,350); real data preserved.
- **Installer v2.4.0** built (`desktop/release/ECD World Manager Setup 2.4.0.exe`).

---

## 2026-12-19 — Multi-photo products, custom collections + SKU auto, category counts, expenses, credit ledger, owner desktop pricing (v2.3.0)

- **Data model:** added `Expense`, `CreditAccount`, `CreditInvoice`, `CreditInvoiceItem`, `CreditPayment`
  (Prisma db push on shared Neon); `Category` counts computed via product relations. Sync revision now
  fingerprints expenses/credit too.
- **Feature 1 — multiple photos:** the desktop product editor already accepted multi-select; strengthened
  UX (`multiple` file input, sequential upload progress "Uploading 1 of N…", explicit hint, type filter),
  verified two photos uploaded in one selection, stored as WebP, shown as website gallery (storefront
  ProductGallery already renders thumbnails) and in the owner Stock popup.
- **Feature 2 — collections:** Collections card in Add/Edit product now has a search box, scrollable
  list (`max-h-44`), product counts and an inline **Add your own collection** input; new categories queue
  locally (`pending_categories`) and sync via `newCategories`, then appear on website shop/filters with
  counts. Desktop Products page shows filterable collection chips.
- **Feature 3 — auto-SKU:** typing a new product name calls `products:suggestSku` → e.g. `ECD-VTP-001`
  (initials + next free sequence), editable; server has an auto-SKU fallback when SKU is blank.
- **Feature 4 — category counts:** desktop Products chips + ProductModal counts, owner dashboard Stock
  category chips with counts and `?category=slug` filter, storefront shop category counts (existing) now
  include newly synced collections. Verified counts All 52 / Blocks 4 / Sensorial 20 / Language 24 /
  Toys 3 / ECD Materials 42.
- **Feature 5 — expenses:** new Owner **Expenses** page (range tabs, totals, by-category breakdown, add
  form, delete, pagination, CSV) and desktop **Expenses** page (Tea & food, Transport, Bills & rent,
  Packaging & supplies, Owner withdrawal, Other; today/month totals; recent list). Overview adds Shop
  expenses + Net profit after expenses cards; summary export updated. Offline queue `pending_expenses`.
- **Feature 6 — credit (Udhaar) ledger:** desktop **Credit** page: accounts, credit invoices built from
  a product cart at typed rates (stock reduced immediately, no payment), printable invoice slip via
  Electron `webContents.print` + `.print-slip` CSS (shop header, customer, items, totals, previous
  balance, total due, signatures), record payments (Cash/Card/Online transfer/Bank transfer). Server
  assigns `ECD-CR-YYYY-NNNN`, validates stock, idempotent by clientRef; offline pending tables for
  accounts/invoices/payments with snapshot reapply. Owner **/owner/credit** page: Outstanding/Credit
  given/Received/Advance cards, search, account cards with invoices & payments history, inline record
  payment, CSV export. Overview adds Credit outstanding card.
- **Feature 7 — owner desktop mode:** login screen now has Product manager / Owner tabs.
  `POST /api/owner/desktop-login` verifies owner credentials with the shared escalating LoginGuard and
  returns a 12h `owner-desktop` JWT (separate audience/derived secret, no-store/noindex, main-process
  memory only). Owner sees only **Pricing & profit**: bought-at / sells-at inputs, live profit/unit,
  margin %, stock value at cost, potential profit, average margin; saves via owner-only
  `products:savePricing` IPC + sync. Staff snapshots now return `costPrice: null` and staff cost price
  pushes are ignored/preserved server-side.
- **Nav/UI:** owner floating nav now 7 tabs (Overview/Orders/Stock/Credit/Expenses/Team/Activity; fits
  mobile 366px). All owner Links keep `prefetch={false}`; new routes inherit loading skeleton.
- **Verified:** local API + browser + Electron end-to-end: category sync, auto SKU, 2 photos, expenses,
  credit invoice `ECD-CR-2026-0001` stock 10→8, payment, slip content/print button, owner pricing
  200→250 / 650→700 in DB, staff cost tamper ignored, website expenses add/delete, credit payment
  balance drop, CSV exports, storefront mini-farm 4 gallery thumbnails. Test rows cleaned; real DB data
  untouched (52 products, 5 categories, 1 staff, 2 orders). **Desktop installer v2.3.0 built.**

---

## 2026-12-17 — Faster owner navigation, escalating lockouts, equal-height dashboard rows

- **Navigation speed:** production timings were 1.1–2.7s per tab. Added `owner/(dash)/loading.tsx`
  skeleton, moved the header bell into `OwnerBellServer` inside `<Suspense>` (no longer blocks
  layout), `getOwnerDashboard` runs 5 parallel scoped queries, `getOwnerOrders`/`getOwnerActivity`
  fetch count+page in parallel, `getOwnerStaff` replaced 2n per-staff queries with 4 parallel groupBy
  queries. **Prefetch storm fixed:** Next was prefetching every status/channel/range/activity-filter
  and list-item Link on each page (dozens of `_rsc` serverless+DB requests per load); `prefetch={false}`
  on all owner Links now — background `_rsc` requests on Overview: 0. Verified production nav
  (second pass): URL/skeleton ~280–300ms, content Orders 298ms, Stock 306ms, Team 282ms, Activity
  342ms, Overview 730ms (first pass 0.3–1.6s, previously 1.1–2.7s with no skeleton). Added a real
  `src/app/favicon.ico` (from icon.png) to remove the lone `/favicon.ico` 404 console error.
- **Escalating login lockout (`LoginGuard`):** replaces 15-min flat limit for owner/staff logins.
  Attempts 1–5: "5 of 6 … 1 of 6 attempts remaining."; 6th failure: locked 1 minute; after the first
  lock expires, any single wrong attempt locks 30 minutes; success clears the guard. Both owner form
  and desktop staff login show the messages (owner verified in browser; staff API verified). Fixed
  message bug where a 1-minute lock said "30 minutes" (threshold based on retryAfter).
- **Session revocation:** added `StaffUser.tokenVersion`; password change/edit increments it and
  heartbeat/sync reject old tokens (verified heartbeat 200 → 401 after bump). `tokenVersion` default 0
  keeps existing tokens valid until a password change.
- **Equal-height dashboard rows:** removed `items-start` from Overview grids so cards sharing a row
  stretch to equal height (Revenue ↔ Payment methods, Recent orders ↔ Worker activity, Top products
  ↔ Low stock) even when one side is empty; empty-state text centered with `flex-1`. Verified local:
  empty 239/239, 176/176, 113/113; seeded 239/239, 384/384, 289/289 with lists filling cards.
- **Security follow-ups:** fixed duplicate `img-src` CSP directive (browser console); CSP now also has
  `script-src-attr 'none'`, `frame-src 'none'`, `worker-src 'self'`, `manifest-src`, `media-src`,
  `upgrade-insecure-requests`; `/owner/*` responses get `Cache-Control: private, no-store, max-age=0`;
  image responses add `CSP default-src 'none'; sandbox`; sync body arrays capped; `clientIp` prefers
  `x-vercel-forwarded-for`. Residual: CSP `'unsafe-inline'` for Next bootstrap/styles; Prisma CLI
  tooling advisories need Prisma 7.
- **Desktop:** no code change required this round (v2.2.2 installer stays current); server messages
  surface in the existing login error area.

---

## 2026-12-17 — Security audit & hardening + dashboard flex-fill cards; desktop v2.2.2

- **Critical data leak fixed:** `/api/sync` snapshot returned every Setting row (including
  `owner:credential` hash + `owner:email`); now whitelisted to public keys only (announcement,
  freeDeliveryThreshold, email, phone, whatsappNumber).
- **Sync auth hardened:** added `syncStaff()` (`X-Staff-Token` JWT verified + active StaffUser lookup);
  `/api/sync` GET/POST, `/api/sync/ping`, `/api/sync/upload` require BOTH `Authorization: Bearer
  SYNC_KEY` and a valid staff token; identity (worker/staffId) derived from token and body values
  ignored; sync order updates are status-only (paymentMethod can only be changed by owner dashboard).
  Desktop v2.2.2 stores staff JWT in main-process memory only (`setStaffToken`), sends `X-Staff-Token`
  on ping/sync/upload, removes pre-login launch sync; renderer/API expose no token.
- **Session security:** `session-secret.ts` requires OWNER_SESSION_SECRET or SYNC_KEY (>=16, no default);
  owner/staff JWTs now set issuer + audience (`ecd-world` / `owner-session|staff-session`).
- **Persistent rate limiting:** Prisma `RateLimit` model + `rate-limit-db.ts` (hashed keys);
  owner login 6 failures/15m, staff login 10/15m (+ dummy scrypt verify for unknown users), public
  orders 10/10m. Verified lockouts live (owner correct password blocked while locked; staff 429).
- **Passwords/input:** min 8 chars for staff; payment method whitelists on public orders + owner update;
  order reference P2002 retry; upload raster-only whitelist, 25MP pixel cap, WebP re-encode, generic
  errors; `/api/images/[id]` safe mime + nosniff; `/api/health` reduced to `{ ok }`; owner/maintenance
  endpoints `X-Robots-Tag` (owner page also noarchive).
- **Electron:** `will-navigate` allowlist + external link browser handoff, permission request/check
  denied; renderer re-verified no token/localStorage (only storefront cart/wishlist).
- **Dashboard layout:** replaced fixed 3-row heights with flex-column cards (`items-start` grid);
  lists `min-h-0 flex-1 overflow-y-auto` inside max-height cards (24rem Recent orders/Worker activity,
  20rem Payments/Top products/Low stock). Short cards fit content (no dead space); tall lists fill card
  and scroll to bottom border.
- **Deps:** desktop audit 0; website runtime clean; 4 high advisories remain in Prisma CLI/config
  build tools (deepmerge-ts/effect; needs Prisma 7 major, not runtime-reachable). Desktop installer
  2.2.2 rebuilt. Test data cleaned; all tests passed.

---

## 2026-12-17 — Dashboard compact scroll lists, bell tick-only mark-read, shared pagination for Orders & Activity

- **Dashboard lists:** wrapped Payment methods, Recent orders, Worker activity, Top products and Low
  stock `<ul>` in `.list-scroll` with max-heights (~3 rows: 5.5rem / 17.25→16.5rem / 11.5rem / 8.5rem /
  5.5rem) + `overflow-y-auto`; thin sand scrollbar + `overscroll-behavior: contain` in globals.css.
- **Bell:** removed the toggle/“mark as unread” button entirely (Circle icon + toggleRead removed);
  unread rows show only the tick (markRead → true), read rows show only delete; kept Mark all read.
- **Pagination:** new shared server component `components/owner/pager.tsx` (Showing X–Y of Z, Prev /
  windowed page numbers / Next, aria labels). `getOwnerOrders` now paginates (total/pages/safePage,
  default 10/page) returning `{ items, total, page, pages, pageSize }`; Orders page adds `page` param +
  `OwnerPager` preserving status/channel/q; Activity page uses 20/page and `OwnerPager` preserving
  filter/member; Stock page switched to the same `OwnerPager` (20/page).
- Verified locally (seed 12 orders, 25 activity, 6 low-stock, 4 payment methods): 5/5 lists clipped +
  scrollable (~3 rows visible) desktop+mobile; bell 3 ticks → 2 + badge 2, no unread toggle; Orders
  page 2 works (2 rows, Showing 11–12 of 12) + filtered next href keeps status; Activity page 2 (5 rows,
  21–25); member page 2 keeps member/page=2 (2 rows, 21–22 of 22); Stock Showing 1–20 of 51. Data cleaned.

---

## 2026-12-16 — Team Edit modal + data kept per member (staffId) + navbar width fix; desktop v2.2.1

- **Schema:** `ActivityLog.staffId` and `Order.staffId` (nullable, indexed) so every worker action / shop
  sale / status update stays linked to the staff account even if renamed or deleted.
- **Team Edit:** replaced standalone Reset password with **Edit** modal (name, username, current password,
  new + confirm). Normal change validates current password via `ownerUpdateStaffAction`; **Reset password**
  inside the edit modal switches to new + confirm only (no current password). Server action
  `ownerResetStaffPasswordAction` replaced; `ownerDeleteStaffAction` removes only the StaffUser row — orders
  and activity are never deleted. Team cards show actions count, shop sales count/value and a View activity
  link (`/owner/activity?member=<staffId>`); delete dialog states history is kept.
- **Activity member filter:** `getOwnerActivity({ memberId })` combines category filter + staffId/worker name
  match via AND; Activity page preserves member across category pills/dropdown, pagination and CSV export;
  "Show all team" resets. Export route supports `member`.
- **Sync:** desktop sends `staffId` (current signed-in StaffUser id) with every sync; server stores it on
  shop-sale orders, product/order `ActivityLog` rows and order-update logs. Desktop version bumped to 2.2.1.
- **Navbar fix:** `nav` had `max-w-sm` at all breakpoints, clipping Team/Activity on desktop; added
  `sm:max-w-none` (desktop width now 570px, all 5 tabs inside the pill).
- Verified locally (e2e): Edit reset mode/new/confirm → new password works, old fails; wrong current rejected;
  correct current + new works; rename → login works; Team stats; member filter + category preserved; delete
  staff keeps orders/activity and `?member=<id>` still works; DB staffId on orders/activity; desktop v2.2.1
  sale/status update carry staffId; navbar `allInside: true`; description duplicates 1. Test data cleaned.

---

## 2026-12-16 — Owner v5 (stock popup fixes, channel orders, Team accounts) + Desktop v2.2.0 (POS sales, orders, username/password login)

- **Schema:** `Order.channel` (`website` | `shop`, default website), `Order.clientRef` (unique, idempotency
  for offline shop sales), `StaffUser` (name, username unique, passwordHash scrypt, active, lastLoginAt,
  lastSeenAt). Revision split: `getSyncRevision` (orders/products/categories for desktop watcher) vs
  `getOwnerRevision` (+ activity count/max/read + staff updatedAt/lastSeenAt for live owner refresh).
- **Owner dashboard fixes:** stock detail popup card restructured as flex column with inner scrolling body
  so all corners stay rounded (24px), footer/header fixed; slug wraps fully (`break-words` +
  `overflow-wrap:anywhere`, no truncate); body scroll locked while open and restored on close; descriptions
  moved full-width below the image/info grid and duplicates collapsed (whitespace-normalized compare);
  removed Activity page insight cards; Team page `/owner/team` (create account name+username+password,
  reset password modal, pause/activate, delete confirm, online/offline + last login/seen); nav now 5 tabs
  (Overview/Orders/Stock/Team/Activity) stacked on mobile; Orders page channel filter (mobile second brand
  dropdown, desktop pills) + ChannelPill badges on list/detail/dashboard recent orders + Channel column
  in CSV export; orders channel filter param.
- **Staff auth APIs:** `/api/staff/login` (scrypt verify, rate limit, token JWT 14d, sets lastLogin/Seen),
  `/api/staff/heartbeat` (updates lastSeenAt; 401 disabled), `/api/staff/logout`; `src/lib/staff-auth.ts`,
  `order-ref.ts` shared; `owner-staff-actions.ts` server actions.
- **Desktop v2.2.0:** local PIN/Change PIN removed; login = owner-created username + password via server;
  20s presence heartbeat, forced sign-out when disabled; 3 pages — **Record sale** (POS cart, unit price
  override for price-on-request items, payment method pills, optional customer, receipt + queued-offline
  receipt, today's totals by payment method, recent shop sales), **Orders** (website + shop channel
  tabs/counts, status filter, items to prepare, status dropdown syncing back, live refresh), Products;
  SQLite orders cache restored with channel/client_ref/pending_order_status/pending_sales tables and
  migration resetting lastPull; `/api/sync` extended with `shopSales` (processed before product upserts,
  idempotent via clientRef, stock validation + decrement, `Shop sale` activity, `saleResults`, snapshot
  includes channel/clientRef + created orders); local stock decremented immediately, offline queue retried
  by watcher. Installer `ECD World Manager Setup 2.2.0.exe`.
- Verified locally (e2e): owner Team create/login/heartbeat/Pause; orders channel filter + CSV; activity
  cards removed; stock modal radii/scroll-lock/slug/description; desktop staff login, presence, POS sale
  ECD-2026-0003 (Pink 3→1, Card ₨1,000, activity Rashid), Orders both channels, status update packed
  pushed/logged, live incoming website order auto-pulled, sign-out/reopen login. Data cleaned afterwards.

---

## 2026-12-16 — Owner dashboard v4 (read/unread + delete activity, filters, stock popup, payment insights) + desktop v2.1.0 login flow

- **Schema:** `ActivityLog.read Boolean @default(false)` (+ index) pushed to Neon. Unseen count is now
  `count(read = false)`; Owner's own order updates are created with `read: true`. Revision fingerprint
  (`sync-revision.ts`) now includes the read count so read/unread changes trigger live refresh.
- **Owner actions:** replaced seenAt setting with `ownerMarkAllActivityReadAction`,
  `ownerMarkActivitiesAction(ids, read)`, `ownerDeleteActivityAction(id)`,
  `ownerDeleteActivitiesAction({ ids | all })` — all requireOwner + revalidate layout.
- **Bell dropdown:** no longer auto-clears on open; unread dots + "Unread" label, per-item mark
  read/unread & delete (optimistic local updates), "Mark all read" shortcut, See more; visiting Activity
  marks everything read. Bell + buttons have cursor-pointer (base CSS rule in globals.css for all
  buttons/selects/summary).
- **Activity page:** insight cards (Payment methods · last 30 days with the exact empty-state text, Top
  products · last 30 days, Low stock); filters All activity / Orders / Payments / Top products / Worker
  activity / Low stock (pills on desktop, branded dropdown on mobile like Orders), CSV export carries
  `filter=` and a Read column; checkbox selection with Select all, bulk Mark read/unread, Delete selected,
  Delete all, single delete, brand confirm dialog (no native window.confirm), optimistic updates, Read/
  Unread pills; pagination preserved filter.
- **Stock page:** banners are buttons opening a detail popup (image gallery, pills, price, cost, regular
  price, SKU, slug, updated date, collections, short/full description, View on website); modal z-60 so the
  floating nav no longer overlaps it on mobile.
- **Desktop v2.1.0:** removed SetupScreen; app always opens at login. If no PIN is set, name-only sign-in
  works and the sidebar Change PIN modal becomes "Set a PIN" (no current PIN field); once set, PIN is
  required on every login/change. Minimize/restore keeps session; reopening app requires login (in-memory
  session). AuthStatus is `{ hasPin, signedIn }`; removed `auth:setup`.
- Verified locally (e2e): bell read/unread/delete + cursor pointer; activity insights/filters/export/bulk
  actions/confirm modal/single delete; stock popup mobile + desktop; desktop PIN flow (no-pin login → set
  PIN → minimize keeps session → sign out requires PIN → wrong PIN rejected → reopen at login). Test data
  cleaned (`orders 0`, `activity 0`, Pink Tower restored to stock/cost null).

---

## 2026-12-16 — Desktop v2.0.0: Product Manager only (Owner role removed) + sync queue/preservation fix

- **Owner role removed from desktop** (owner now works from `/owner` web dashboard):
  - Single PIN (`pin:manager`, backwards-compatible with existing role-split installs), setup screen
    asks PIN + confirm; login asks name + PIN (worker attribution); lockout logic unchanged.
  - Renderer reduced to `Products` only + sidebar (sync status, Sync now, Change PIN modal, Sign out,
    signed-in name). Deleted Dashboard.tsx, Orders.tsx, Settings.tsx; removed their IPC handlers and
    preload API (`orders`, `dashboard`, settings set/test, backup, open data folder).
  - Local SQLite drops `orders` and `pending_order_status` tables on launch and no longer stores orders
    from the sync snapshot; sync payload sends only products + deletedSlugs.
  - `ChangePinModal` verifies current PIN, validates new PIN + confirm.
  - Desktop version bumped to 2.0.0; installer `ECD World Manager Setup 2.0.0.exe`.
- **Sync reliability fixes:**
  - Syncs are now serialized in a queue instead of rejecting with "A sync is already running"; a save
    during a launch/background sync runs right behind it.
  - `applySnapshot` preserves local edits made while a sync was in flight (compares dirty rows'
    `updated_at` against the sent payload stamps) and `performSync` loops up to 3 follow-up passes while
    `hasPendingChanges()` is true. Fixes a data-loss race where an in-flight snapshot overwrote a quick
    second toggle. `saveProduct` now also clears any pending delete for the same slug.
  - Watcher intervals tightened to 2.5s focused / 5s backgrounded.
- Verified locally: production Vercel functions in `sin1` (full sync ~260ms, ping ~600ms); PM-only flow
  e2e (setup PIN mismatch, wrong PIN, products 51, no orders table, change PIN, old PIN rejected, new
  PIN works); rapid toggle off→on during in-flight sync ended in stock with both activity rows and
  `dirty=0`.

---

## 2026-12-16 — Realtime sync (revision watcher) + live owner dashboard; desktop v1.2.0

- **Why not WebSockets:** Vercel Functions are short-lived and Neon has no push channel; a persistent
  WebSocket would need extra hosting (Railway/Fly + LISTEN/NOTIFY or Pusher/Ably). Instead used a cheap
  revision fingerprint + fast watcher: near-instant sync with zero new infrastructure.
- **Server:** `src/lib/sync-revision.ts` (one raw-SQL query: counts + max updatedAt/createdAt for orders,
  products, categories, activity) and `src/lib/sync-auth.ts`. New `GET /api/sync/ping` (sync key) and
  `GET /api/owner/revision` (owner cookie). `POST /api/sync` now returns `revision`; fixed a race by
  capturing `capturedAt` then reading revision then querying the snapshot, so `since` can never skip a
  change that landed at the same moment.
- **Desktop 1.2.0:** `checkForChanges()` pings every 3s focused / 6s backgrounded, immediate on window
  focus; syncs when revision changes OR local pending changes exist (offline retry); stores `lastRevision`
  (reset when URL/key changes). Local saves still push immediately. `hasPendingChanges()` helper in db.
- **Owner dashboard live:** `OwnerLiveRefresh` in `/owner` layout polls `/api/owner/revision` every 5s
  (paused while an input/select is focused, 20s when hidden) and calls `router.refresh()`; OwnerBell syncs
  its unseen count when the layout re-renders so the badge and recent list update live.
- Verified locally: owner dashboard auto-refreshed in 3.6s with new order + bell badge; desktop watcher
  pulled website order automatically, pulled owner status/payment update automatically, and manager got
  the live sync toast; `/api/sync/ping` 401 unauth, revision matches sync response. Desktop installer
  rebuilt as v1.2.0 (`ECD World Manager Setup 1.2.0.exe`).

---

## 2026-12-16 — Owner dashboard v3: custom date range, bell dropdown, branded orders filter, custom CSV dates

- **Custom range:** `owner-stats.ts` now parses `?from=YYYY-MM-DD&to=YYYY-MM-DD` (or `?range=custom`) into a
  custom selection with daily (<=31 days), weekly (<=183 days) or monthly buckets; reversed dates swap,
  partial params fall back to 30 days. `CustomRangePicker` pill opens a brand popover with From/To date
  inputs and Apply; it sits after the preset pills and highlights forest when active.
- **Orders mobile filter:** replaced the native select with a custom brand-styled listbox (`orders-filter.tsx`):
  forest active option with check mark, rounded white panel, click-outside/Escape, URL keeps `q`.
- **Bell dropdown:** `owner-bell.tsx` now opens a popover (full-width under header on mobile, anchored on
  desktop) with the 5 most recent activities from `getOwnerRecentActivity`, a forest **See more** button
  to `/owner/activity`, and marks notifications seen when opened.
- **CSV custom dates:** `ExportMenu` is now a download form: report picker, Current range vs Custom dates
  toggle, From/To date inputs, **Download CSV** (triggers `/api/owner/export`). Export route reads
  `from`/`to` with `until` filtering across summary, revenue, orders, payments, products; custom filename
  `ecd-<type>-custom-<from>_to_<to>-<date>.csv`; orders export still defaults to all time when no range.
- Verified locally: bell dropdown → See more; custom range 60→10 days shows Rs 800 / 1 order / weekly chart;
  250-day range monthly; export custom weekly CSV downloaded; custom orders export 1 row (Cash only);
  orders listbox filters Delivered → 2 orders; 0px mobile overflow.

---

## 2026-12-16 — Owner dashboard UX upgrades (floating nav, bell, date range, CSV exports)

- **Floating nav:** `owner-nav.tsx` is now a fixed bottom-centre pill (brand forest active pill, backdrop
  blur), works on phone and desktop; layout keeps safe-area bottom padding.
- **Orders mobile filter:** horizontal-scroll pills replaced by a styled dropdown (`orders-filter.tsx`) on
  mobile; desktop keeps pills.
- **Notification bell:** `owner-bell.tsx` in header shows unseen activity count (excludes Owner's own
  actions), clears on opening Activity via `ownerMarkActivitySeenAction` storing `owner:activitySeenAt`.
- **Date range:** `owner-stats.ts` rewritten for 7d / 30d / 90d / month / all-time with bucketed series
  (daily, weekly, monthly). Overview, payments, top products and profit follow the selected range; active
  orders and stock alerts stay current.
- **CSV export:** new `GET /api/owner/export` (owner session required, 401 otherwise) with types summary,
  revenue, orders (respects status + q, defaults all time), payments, products, stock (respects q), activity.
  Overview has an Export CSV menu; Orders / Stock / Activity have Export CSV links.
- Verified locally: range totals 2,350 (30d) / 3,150 (90d) / 4,150 (all), payment split, 7→12 chart bars,
  bell 1 unseen → clears → 1 after new order, mobile dropdown filter, all 7 CSV types + filters + 401.

---

## 2026-12-16 — Online owner dashboard + worker attribution + payment methods

- **Online owner dashboard** at `/owner` (website routes, works on any phone; PWA manifest + icons for
  Add to Home Screen). Pages: Overview (revenue, profit, active orders, stock alerts, 14-day chart,
  payment-method breakdown, recent orders, worker activity, top products, low stock), Orders (filter,
  search, detail, update status + payment), Stock (read-only), Activity (audit trail).
- **Owner login**: `/owner/login`, email + password (scrypt hash stored in `Setting` keys
  `owner:email` / `owner:credential`, seeded from `.env` OWNER_EMAIL/OWNER_PASSWORD; env fallback).
  30-day JWT cookie (`jose`, secret derived from SYNC_KEY), `src/proxy.ts` gates `/owner/*`, rate limited.
- **Worker attribution**: product manager types their name at desktop login; saved as `workerName`;
  sync sends `worker`; `/api/sync` diffs products and writes `ActivityLog` rows
  (product.created/updated/deleted, order.updated); `/api/orders` logs `order.created` as "Website".
- **Payment methods**: checkout options now Cash / Card / Online transfer; desktop order modal has
  "Payment received by" select; sync sends `orderUpdates[{ id, status, paymentMethod }]`.
- Desktop v1.1.0 installer rebuilt (`ECD World Manager Setup 1.1.0.exe`).
- Verified: e2e manager "Rashid" stock 20→18 logged; order Card → owner update Cash + confirmed logged;
  owner dashboard mobile 390px login/overview/orders/activity/stock all pass, 0px overflow.

---

## 2026-12-16 — Desktop app: separate Owner and Product Manager roles

- First launch asks for two PINs (owner + product manager), stored as scrypt hashes in the local
  SQLite; asked on every launch; 5 wrong attempts → 1 minute lockout.
- **Owner** nav: Dashboard, Orders, Stock (read-only), Settings (+ change PINs). No product editing.
- **Product manager** nav: Products only. No cost column, no cost field, no dashboard/orders/
  settings; sync key masked; cost price preserved on save.
- Enforced in the Electron main process (`guard()` on every IPC handler) — not just UI hiding.
  Verified via e2e: manager's `dashboard`, `orders` calls rejected, `settings.get` returns no
  syncKey, cost stayed 1200 after manager edit.
- Installer rebuilt with the role system.

---

## 2026-12-15 — Desktop Product Manager (Electron) + website sync

**Decision.** Client wants an installable Windows app for product management + a simple
sales/profit dashboard. The app is offline-first (local SQLite) and syncs with the website;
the website's `/admin` was removed.

**Website.**
- Prisma: `Product.costPrice`, `Product.stock`, new `UploadedImage` (photos stored in Postgres,
  served by `/api/images/[id]` — no Blob dependency). `AdminUser` removed.
- `POST/GET /api/sync` (Bearer `SYNC_KEY`): push products/deletions/order statuses, pull products,
  categories, orders changed since last pull. `/api/sync/upload` → sharp WebP → Postgres.
- Orders: rejects out-of-stock (409) and decrements tracked stock; storefront shows Out of stock.
- Removed `/admin`, admin API, auth, proxy, bcryptjs, jose, @vercel/blob.
- `preflight` now needs only `DATABASE_URL`.

**Desktop (`desktop/`).**
- Electron 45 + React 19 + Vite 8 + Tailwind 4 + **node:sqlite** (Electron 45 ships Node 24, so no
  native module / node-gyp needed). electron-builder NSIS → 118 MB installer.
- Screens: Dashboard (revenue, profit, active orders, stock alerts, 14-day chart, top products),
  Products (search, pagination, edit/add/delete, stock toggle, cost, images upload), Orders
  (status filter, detail, status update → syncs back), Settings (URL, key, test, sync, backup).
- Sync engine in main process: dirty flags + pending deletes/statuses, 60s auto-sync + launch +
  manual; `SYNC_KEY` can be embedded at build time as the default.
- Verified with Playwright Electron e2e against local website: connect, sync 51 products, edit
  cost/stock → website updated, out-of-stock → storefront shows Out of stock, order created on
  website → appears in desktop → status change → website updated. Packaged app launches.

**Gotchas.** npm blocked Electron/better-sqlite3 postinstall scripts; better-sqlite3 rebuild
needed Electron headers and timed out → switched to `node:sqlite`. Root tsconfig had to exclude
`desktop` so `next build` doesn't typecheck it.

**Open.** Add `SYNC_KEY` to Vercel env + redeploy; installer is unsigned; Cloudflare DNS cutover.

---

## 2026-12-04 — Mobile polish, pagination, order filters

- Admin mobile dropdown now animates (opacity + scale, 200 ms ease-out) like the storefront menu,
  and gained a "View site" link.
- Products list paginated at 20 per page with prev/next and page numbers (`?page=2`).
- Orders page: the scrolling status pills became a filter dropdown with counts; the table no
  longer scrolls sideways (columns collapse on mobile) and each row has a 3-dot menu
  (Open order / Message customer).
- Storefront hero collage: on phones the caption sat **on top of** the product photo and wrapped
  to two lines. Captions now sit below the image on mobile; the floating label stays on desktop.

---

## 2026-12-04 — Admin UX fixes, branding, security pass

**Client feedback addressed.**
- Orders badge showed a stale count (layout is not re-rendered on navigation). It now comes from
  `/api/admin/pending-count`, fetched by a client hook on every route change.
- Mobile admin nav was a horizontal scroller; replaced with a dropdown menu (matches the
  storefront mobile menu).
- Product form: the save button moved out of the sidebar to a full-width bar at the very end, so
  pricing/collections/images are not skipped.
- Products table no longer scrolls sideways. Category hides below `lg`, status below `sm`, and
  each row has a 3-dot menu (Edit / View / Delete).

**Branding from the old WordPress site.**
- Logo pulled from `cropped-Asset-1@2x.png` → `public/brand/logo-256.png` (emblem, used in header,
  footer, admin sidebar) and `src/app/icon.png` (favicon).
- Real contact details read from WP settings: **eesa.wali@gmail.com**, **01792088814**. Added a
  `phone` setting, shown in the footer and contact page. WhatsApp number is still a placeholder
  (the published number is likely a landline, not WhatsApp).

**Security pass.**
- Show/hide eye on every password field.
- Login throttled (6 / 15 min per email+IP), order API throttled (10 / 10 min per IP).
- Security headers: CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy,
  COOP.
- JSON-LD `<`, `>`, `&` escaped.
- Uploads: Vercel Blob when `BLOB_READ_WRITE_TOKEN` exists, local disk otherwise.
- Verified: 401 upload without session, 422 invalid orders, rate limit blocks the 7th attempt,
  order created + visible in admin, product created with image + deleted.

**Note.** `npm audit` flags 4 high in the Prisma CLI (build-time `effect` ReDoS). Fix requires
Prisma 7, which changes the datasource API — deferred.

---

## 2026-12-04 — Vercel deployment (Neon Singapore)

**Live.** https://ecd-world.vercel.app — build green, admin login works, 51 products.

**What broke, in order.**
1. Build failed: `The table main.Product does not exist` — SQLite is gitignored and Vercel has no
   disk. Added a `prebuild` env check with actionable messages.
2. Build failed again: `SESSION_SECRET` missing in Vercel — the preflight named it.
3. Build failed again: `P2024` connection pool timeout. Root cause: **Vercel builds in `iad1`
   (Virginia)`** while Neon is in **`sin1` (Singapore)**. Prerendering 76 pages opened pools per
   worker and every query hit the 10 s timeout.

**Fix.** The build no longer touches the database:
- storefront routes are `force-dynamic`; `generateStaticParams` removed
- `vercel.json` pins functions to `sin1` so runtime queries are local to Neon
- Prisma pool: `pgbouncer=true`, `connection_limit=5`, `pool_timeout=60` (Neon pooled endpoint)
- React `cache()` dedupes layout+page queries per request
- `/api/health` returns sanitised connectivity + counts

**Verified on production.** `/api/health` → `ok, 213 ms, 51 products`; `/admin` → login →
dashboard; 51 rows; orders page loads. First request after idle is ~4 s (Neon free tier cold
start), then milliseconds.

**Gotcha.** A stale `ecd_admin` cookie signed with an older secret caused a redirect loop
(proxy verified the JWT, the page disagreed). The proxy now only checks cookie presence;
`requireAdmin()` does the real verification.

**Open.** Change the seeded admin password, real WhatsApp/email, uploads to object storage,
custom domain cutover.

---

## 2026-12-04 — Custom admin panel, replacing WordPress

**Decision.** The old WP install has 51 products, **2 orders ever**, 8 plugins and WooCommerce
8.3.0 (2023). Keeping it as a headless CMS would preserve the security surface without adding
value, so the client gets a small admin inside the Next app instead.

**Built.**
- Prisma 6 + SQLite (Postgres-ready schema) — `AdminUser`, `Product`, `ProductImage`,
  `Category`, `Order`, `OrderItem`, `Setting`.
- Auth: bcrypt + signed JWT (`jose`) in an HttpOnly cookie, guarded by `src/proxy.ts`.
- Admin screens: dashboard, products (search/add/edit/delete, images, price-on-request,
  categories), orders (list/detail/status), settings (WhatsApp, email, announcement, password).
- Image upload route with sharp → WebP; session-guarded.
- Orders are now persisted: `POST /api/orders` recalculates prices server-side, issues a
  reference (`ECD-YYYY-NNNN`), and checkout opens WhatsApp with that reference.
- Storefront refactored to read from the database (`catalog-db.ts`), with a `(store)` route
  group so admin doesn't inherit the storefront chrome. Edits revalidate via `revalidatePath`.

**Gotchas hit.**
- Prisma 7 removed `url` from `schema.prisma` and requires driver adapters → pinned the stable
  **6.19.3** line instead.
- `WP_BASE_URL` in `.env.local` included `/wp-admin/`, so scripts were building
  `/wp-admin//wp-login.php`. Normalise the base by stripping the path.
- WordPress login appeared to fail: credentials were fine, but .NET's `CookieContainer` drops
  `wordpress_sec_*` because WP sets it at two paths. Managed the `Cookie` header manually.
- sharp failed inside the route until it was externalised — `serverExternalPackages: ["sharp"]`.
- Next 16 deprecates `middleware.ts`; renamed to `src/proxy.ts`.

**Verified.** Build passes; login guard; 51 products; edit → storefront shows the new price;
order created via checkout appears in admin; uploads return WebP; 15 routes at 320/390 px with
no overflow.

**Open.** Change the seeded admin password; move uploads to object storage; switch to Postgres
before deploy; real WhatsApp number.

---

## 2026-11-25 — Mobile fixes: long product names, footer alignment, 320 px

- **Root cause of the cart overflow:** long product names ("Brown Stair (Brown Lacquer)",
  "Geometric Solids With Stand", "11 Colored Pencils…") kept their full min-content width,
  so the grid column forced the page 46 px wider than the viewport and pushed the delete
  button off-screen. Fixed by adding `min-w-0` to the grid/flex ancestors and switching
  cart/checkout names from `truncate` (nowrap) to `line-clamp-2` (wraps to two lines).
- **Header at 320 px** overflowed by 14 px. Wordmark, menu/search/wishlist/cart padding now
  scale down below `sm`, and `.wrap` drops to 1 rem side padding under 360 px.
- **Footer on mobile** is now centred (`text-center` → `md:text-left`), social pills centred,
  bottom trust bar wraps cleanly without mid-word breaks.
- **Removed test artifacts** that had been committed (`.audit-overflow.js`,
  `.repro-mobile.js`, `repro-cart.png`, `.playwright-mcp/`); added ignore rules for them.
- **Verified:** automated overflow audit across `/`, `/shop`, `/shop/sensorial`, long-name
  product pages, `/cart`, `/checkout`, `/wishlist`, `/about`, `/contact`, 404 at
  **320 / 360 / 375 / 390 px** — 0 px horizontal overflow on every combination.

---

## 2026-11-25 — Pushed to GitHub

- Remote: `https://github.com/MUIZ-UDDIN/ECD-World.git` (`origin`, branch `main`).
- Credential helper: Git Credential Manager (`manager`) configured locally; GCM 2.7.3.
- Initial commit `f950201` — 116 tracked files, ~0.9 MB (node_modules and `.next` ignored).
- Repo was empty; pushed with `git push -u origin main`.

---

## 2026-11-25 — Initial build: Next.js storefront replacing ecdworld.com

**Goal.** Client wants a code-based replacement for their WordPress/WooCommerce store,
with better UI/UX and full responsiveness.

**Decisions.**
- Stack: Next.js 16.4 / React 19.3 / TypeScript 5.9 / Tailwind 4.3 / Zustand 5.
  Chosen over plain React because the shop depends on organic search: SSG product pages,
  `next/image`, per-page metadata and JSON-LD.
- Ordering: cart + wishlist, checkout generates a WhatsApp order message. No payment
  gateway, no DB for v1 (client sells COD / bank transfer in PK).
- Data: pulled from the live WooCommerce Store API instead of scraping HTML.
- Visual: warm-wood Montessori palette (cream / forest / clay), Fraunces + Inter,
  typography-led because source images are only 420–490 px.

**Key finding.** Only 5 of 51 products have a price on the live site; 46 are ₨0. Built an
explicit "price on request" state and a quote path in the cart instead of rendering ₨0.

**Also found.** The Blocks/Toys collections are boxed retail sets ("Kids Home Toys"),
not workshop-made. Copy was corrected to distinguish workshop apparatus from curated
boxed sets, and product care sections switch by category.

**Files.**
- `scripts/fetch-catalog.mjs` → `src/data/catalog.json` + 66 WebP images in `public/products/`
- `src/lib/{catalog,cart,whatsapp,site,nav,utils}.ts`
- `src/store/use-store.ts` (persisted cart + wishlist)
- `src/components/*` (header, footer, search dialog, product card, gallery, purchase,
  cart/wishlist/checkout views, contact form)
- `src/app/*` (home, shop, category, product, cart, wishlist, checkout, about, contact,
  not-found, sitemap, robots)
- `README.md` documents setup + pre-launch TODOs.

**Verified.**
- `npm run build` → 65 routes.
- Browser: add priced + quote item, cart persistence after reload, checkout validation and
  submit → "Order ready to send".
- Responsive screenshots at 390 px and 1440 px across all main pages.

**Open / next.**
- Placeholder WhatsApp number and email in `src/lib/site.ts` — need real values.
- Higher-resolution product photography would lift the design substantially.
- Decide whether orders should be persisted beyond WhatsApp.
