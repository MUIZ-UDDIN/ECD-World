# ECD World — storefront + admin

A rebuild of [ecdworld.com](https://ecdworld.com) — a Pakistan-based maker of Montessori /
early-childhood materials. The live site is a WordPress + WooCommerce theme; this replaces it
with a code-based storefront **and its own admin panel**, so the client can manage the
catalogue without WordPress.

## Stack

| Layer      | Choice                                                    |
| ---------- | --------------------------------------------------------- |
| Framework  | **Next.js 16.4** (App Router, Turbopack, Server Actions)   |
| UI         | **React 19.3** + **TypeScript 5.9** (strict)               |
| Styling    | **Tailwind CSS 4.3** — CSS-first `@theme` tokens           |
| Database   | **Prisma 6** — SQLite locally, Postgres for production     |
| Auth       | bcrypt password hashes + signed `jose` JWT in an HttpOnly cookie |
| State      | **Zustand 5** + `persist` (cart + wishlist, local)         |
| Images     | `next/image`, sharp for upload → WebP                      |

## Quick start

```bash
npm install

# 1. create .env (see the table below)
# 2. create the database and load the catalogue
npm run db:push
npm run db:seed

npm run dev        # http://localhost:3000
```

- Storefront: `http://localhost:3000`
- Admin: `http://localhost:3000/admin`

The seed creates one admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` and imports the 51 products
from `src/data/catalog.json`.

## Environment

`.env` (local) and the host's environment in production. Never commit it.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres **pooled** connection (Neon integration creates it) |
| `DATABASE_URL_UNPOOLED` | Postgres direct connection — used by `db push` / migrations |
| `SESSION_SECRET` | ≥32 chars, signs the admin session cookie |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | used only by `npm run db:seed` |
| `WP_BASE_URL`, `WP_ADMIN_*` | optional, read-only inspection of the old WordPress site |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## Admin panel

`/admin` → sign in with the seeded account. **Change the password in Settings before launch.**

| Screen | What it does |
| --- | --- |
| Dashboard | Product/order counts, new orders, recent activity |
| Products | Search, edit, add, delete; price or *price on request*; categories; image upload with cover/reorder |
| Orders | Every checkout, filterable by status; detail view; status updates; WhatsApp the customer |
| Settings | WhatsApp number, contact email, announcement bar, delivery threshold, password change |

Saving a product revalidates the storefront immediately (`revalidatePath`), so edits appear
without a redeploy.

Auth is a single admin table, bcrypt hashes and a 7-day JWT cookie. `src/proxy.ts` (Next 16's
middleware replacement) guards `/admin/*`; the upload route checks the session itself.

## Catalogue data

Two sources, both seeded into the database:

1. `npm run fetch:catalog` — pulls the 51 products and images from the old WooCommerce Store
   API into `src/data/catalog.json` + `public/products/`.
2. `npm run db:seed` — imports that JSON into Prisma.

After seeding, the database is the source of truth; the storefront reads from it.

**Price on request:** 46 of 51 products have no price. `price: null` renders as *Price on
request* and adds the item to the quote path instead of showing `₨ 0`.

## Ordering

- Priced pieces and made-to-order pieces share one cart.
- Checkout validates the form, `POST /api/orders` stores the order (with a reference like
  `ECD-2026-0001`), then opens WhatsApp with the same reference in the message.
- Prices are recalculated server-side — the client never dictates totals.
- Orders are visible in the admin with a status: `new → confirmed → packed → shipped →
  delivered`, or `cancelled`.

## Structure

```
prisma/
  schema.prisma          models: AdminUser, Product, Category, ProductImage, Order, OrderItem, Setting
  seed.mjs               admin + catalogue + settings
src/
  app/
    layout.tsx           html/body, fonts, metadata
    (store)/             storefront — own layout with header/footer
      page.tsx           home
      shop/, shop/[category]/, product/[slug]/
      cart/, wishlist/, checkout/
      about/, contact/
    admin/
      login/             public
      (dashboard)/       guarded shell: dashboard, products, orders, settings
    api/
      orders/            POST — creates an order
      admin/upload/      POST — session-guarded image upload
    sitemap.ts robots.ts icon.svg not-found.tsx
  components/            storefront + components/admin/*
  lib/
    catalog.ts           types + pure helpers (client-safe)
    catalog-db.ts        server-only Prisma queries
    cart.ts              totals
    auth.ts              sessions, hashing, requireAdmin
    admin-actions.ts     server actions (login, product CRUD, orders, settings)
    db.ts                Prisma singleton
  proxy.ts               admin route guard
```

## Deployment

1. **Storage → Neon** in Vercel, region **Singapore (`sin1`)**, connected to the project.
   The integration creates `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).
2. Add `SESSION_SECRET` in Vercel → Settings → Environment Variables → Production.
3. From your machine (with both URLs in `.env`):
   ```bash
   npx prisma db push      # creates the tables
   npm run db:seed         # 51 products + admin
   ```
4. Build command is `npm run build` (runs `prisma generate` first).
5. `vercel.json` pins serverless functions to `sin1` so they sit next to the database.

**Why the storefront renders on demand:** Vercel builds in `iad1` (Virginia) while the database
is in Singapore. Prerendering 76 pages from that distance exhausted the connection pool and
failed the build (`P2024`). Storefront routes are therefore `force-dynamic` — the build never
touches the database, and requests are served by functions in `sin1`, next to Neon.

**Preview deployments:** if Neon's "database branch per deployment" is enabled, each preview
gets an empty branch and will fail the build. Either disable it in the integration, or add
`prisma db push` to the preview build.

**Image uploads:** they currently write to `public/uploads`, which only works on a server with
a persistent disk. On Vercel, replace the storage call in
`src/app/api/admin/upload/route.ts` with S3 / R2 / Vercel Blob. The rest of the upload flow
stays the same.

## Design notes

- Warm-wood palette: cream `#fbf8f3`, forest `#1b3a2c`, fired clay `#a9532f`.
- Typography-led layout because the source photography is only 420–490 px.
- Responsive from 320 px: 2-column grid on phones, condensed shop toolbar, full-screen green
  mobile menu, stacked admin tables.
- Accessibility: skip link, labelled fields with inline errors, `aria-pressed` toggles,
  focus-visible rings, keyboard search (`⌘K`), reduced-motion support.

## Accuracy warning

The **Blocks** and **Toys** collections are boxed retail sets (`Kids Home Toys`), not
workshop-made. Copy distinguishes "workshop-made apparatus" from curated boxed sets, and the
product care section switches by category. Do not reintroduce blanket "100% solid wood / all
handcrafted" claims.

## Verified

- Production: `https://ecd-world.vercel.app` — build green, `/admin` login works,
  51 products load, `/api/health` reports `database: connected`.
- Admin: login, session guard, product list, edit + save with storefront revalidation,
  image upload (sharp → WebP), order status update.
- Checkout: creates `ECD-2026-0001`, recalcs the subtotal server-side, opens WhatsApp, and the
  order appears in the admin.
- Responsive audit: 15 routes × 320/390 px — zero horizontal overflow.

## Next steps

1. Change the seeded admin password and set the real WhatsApp number / email.
2. Move uploads to object storage and the database to Postgres.
3. Higher-resolution product photography.
4. Optional: email notification when an order is created.
5. DNS cutover — point `ecdworld.com` at this app and retire WordPress.
