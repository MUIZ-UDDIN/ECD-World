import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import type { Category, LocalProduct, ProductInput, ProductsPage, Settings } from "../shared/types";

declare const __DEFAULT_SYNC_KEY__: string;

let db: DatabaseSync;
let dbFile = "";

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

export function initDb(file: string) {
  dbFile = file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS categories (
      slug TEXT PRIMARY KEY, name TEXT, blurb TEXT DEFAULT '', position INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS products (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sku TEXT,
      short_description TEXT DEFAULT '',
      description TEXT DEFAULT '',
      price INTEGER,
      cost_price INTEGER,
      regular_price INTEGER,
      stock INTEGER,
      on_sale INTEGER DEFAULT 0,
      in_stock INTEGER DEFAULT 1,
      featured INTEGER DEFAULT 0,
      published INTEGER DEFAULT 1,
      primary_category TEXT,
      categories TEXT DEFAULT '[]',
      images TEXT DEFAULT '[]',
      updated_at TEXT,
      dirty INTEGER DEFAULT 0,
      synced_at TEXT
    );
    CREATE TABLE IF NOT EXISTS pending_deletes (slug TEXT PRIMARY KEY);
  `);

  // The desktop app is product-manager only now. Purge any order/customer
  // tables left over from the older two-role version so the shop PC holds
  // nothing but the product catalogue.
  db.exec("DROP TABLE IF EXISTS orders; DROP TABLE IF EXISTS pending_order_status;");

  if (getSetting("serverUrl") === null) setSetting("serverUrl", "https://ecd-world.vercel.app");
  if (getSetting("syncKey") === null) {
    setSetting("syncKey", typeof __DEFAULT_SYNC_KEY__ !== "undefined" ? __DEFAULT_SYNC_KEY__ : "");
  }
  if (getSetting("autoSync") === null) setSetting("autoSync", "1");
}

export function getDbPath() {
  return dbFile;
}

export function getSetting(key: string): string | null {
  const row = db.prepare("select value from meta where key = ?").get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string) {
  db.prepare(
    "insert into meta (key, value) values (?, ?) on conflict(key) do update set value = excluded.value",
  ).run(key, value);
}

export function getSettings(): Settings {
  return {
    serverUrl: getSetting("serverUrl") ?? "https://ecd-world.vercel.app",
    syncKey: getSetting("syncKey") ?? "",
    autoSync: (getSetting("autoSync") ?? "1") === "1",
    lastSyncAt: getSetting("lastSyncAt") ?? "",
    lastPull: getSetting("lastPull") ?? "",
    workerName: getSetting("workerName") ?? "",
  };
}

/* ------------------------------------------------------------------ products --- */

function mapProduct(row: Record<string, unknown>): LocalProduct {
  return {
    slug: String(row.slug),
    name: String(row.name),
    sku: String(row.sku ?? ""),
    shortDescription: String(row.short_description ?? ""),
    description: String(row.description ?? ""),
    price: row.price === null ? null : Number(row.price),
    costPrice: row.cost_price === null ? null : Number(row.cost_price),
    regularPrice: row.regular_price === null ? null : Number(row.regular_price),
    stock: row.stock === null ? null : Number(row.stock),
    onSale: Boolean(row.on_sale),
    inStock: Boolean(row.in_stock),
    featured: Boolean(row.featured),
    published: Boolean(row.published),
    primaryCategory: String(row.primary_category ?? ""),
    categories: JSON.parse(String(row.categories ?? "[]")),
    images: JSON.parse(String(row.images ?? "[]")),
    updatedAt: String(row.updated_at ?? ""),
    dirty: Boolean(row.dirty),
  };
}

export function listProducts({
  q = "",
  page = 1,
  pageSize = 12,
}: {
  q?: string;
  page?: number;
  pageSize?: number;
}): ProductsPage {
  const term = `%${q.trim().toLowerCase()}%`;
  const hasQuery = q.trim().length > 0;
  const where = hasQuery
    ? "where lower(name) like ? or lower(slug) like ? or lower(coalesce(sku, '')) like ?"
    : "";
  const params = hasQuery ? [term, term, term] : [];
  const totalRow = db.prepare(`select count(*) as n from products ${where}`).get(...params) as {
    n: number;
  };
  const safePage = Math.max(1, page);
  const rows = db
    .prepare(`select * from products ${where} order by name collate nocase asc limit ? offset ?`)
    .all(...params, pageSize, (safePage - 1) * pageSize) as Record<string, unknown>[];
  return { items: rows.map(mapProduct), total: Number(totalRow.n), page: safePage, pageSize };
}

export function getProduct(slug: string): LocalProduct | null {
  const row = db.prepare("select * from products where slug = ?").get(slug) as
    | Record<string, unknown>
    | undefined;
  return row ? mapProduct(row) : null;
}

export function saveProduct(input: ProductInput): LocalProduct {
  const slug = slugify(input.slug || input.name);
  if (input.originalSlug && input.originalSlug !== slug) {
    db.prepare("delete from products where slug = ?").run(input.originalSlug);
    db.prepare("insert or replace into pending_deletes (slug) values (?)").run(input.originalSlug);
  }
  // Saving this slug cancels any earlier pending delete for it.
  db.prepare("delete from pending_deletes where slug = ?").run(slug);
  const now = new Date().toISOString();
  db.prepare(
    `insert into products
      (slug, name, sku, short_description, description, price, cost_price, regular_price, stock,
       on_sale, in_stock, featured, published, primary_category, categories, images, updated_at, dirty, synced_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, null)
     on conflict(slug) do update set
       name = excluded.name, sku = excluded.sku, short_description = excluded.short_description,
       description = excluded.description, price = excluded.price, cost_price = excluded.cost_price,
       regular_price = excluded.regular_price, stock = excluded.stock, on_sale = excluded.on_sale,
       in_stock = excluded.in_stock, featured = excluded.featured, published = excluded.published,
       primary_category = excluded.primary_category, categories = excluded.categories,
       images = excluded.images, updated_at = excluded.updated_at, dirty = 1`,
  ).run(
    slug,
    input.name.trim(),
    input.sku?.trim() ? input.sku.trim() : null,
    input.shortDescription ?? "",
    input.description ?? "",
    input.price ?? null,
    input.costPrice ?? null,
    input.regularPrice ?? null,
    input.stock ?? null,
    input.onSale ? 1 : 0,
    input.inStock ? 1 : 0,
    input.featured ? 1 : 0,
    input.published ? 1 : 0,
    input.primaryCategory || input.categories[0] || null,
    JSON.stringify(input.categories ?? []),
    JSON.stringify(input.images ?? []),
    now,
  );
  return getProduct(slug)!;
}

export function deleteProduct(slug: string) {
  db.prepare("delete from products where slug = ?").run(slug);
  db.prepare("insert or replace into pending_deletes (slug) values (?)").run(slug);
}

export function setProductStock(slug: string, inStock: boolean) {
  db.prepare("update products set in_stock = ?, updated_at = ?, dirty = 1 where slug = ?").run(
    inStock ? 1 : 0,
    new Date().toISOString(),
    slug,
  );
}

export function getCategories(): Category[] {
  return db
    .prepare("select slug, name, blurb, position from categories order by position asc")
    .all() as unknown as Category[];
}

/* ------------------------------------------------------------------ sync I/O --- */

export function hasPendingChanges(): boolean {
  const products = db.prepare("select count(*) as n from products where dirty = 1").get() as { n: number };
  const deletes = db.prepare("select count(*) as n from pending_deletes").get() as { n: number };
  return Number(products.n) + Number(deletes.n) > 0;
}

export function dirtyProducts(): LocalProduct[] {
  return (db.prepare("select * from products where dirty = 1").all() as Record<string, unknown>[]).map(
    mapProduct,
  );
}

export function pendingDeletes(): string[] {
  return (db.prepare("select slug from pending_deletes").all() as { slug: string }[]).map((r) => r.slug);
}

type ServerProduct = {
  slug: string;
  name: string;
  sku: string | null;
  shortDescription: string;
  description: string;
  price: number | null;
  costPrice: number | null;
  regularPrice: number | null;
  stock: number | null;
  onSale: boolean;
  inStock: boolean;
  featured: boolean;
  published: boolean;
  primaryCategory: string | null;
  categories: string[];
  images: string[];
  updatedAt?: string;
};

export function applySnapshot(
  snapshot: {
    serverTime: string;
    products: ServerProduct[];
    categories: Category[];
  },
  sent: { productStamps: Record<string, string>; deletedSlugs: string[] },
) {
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    // Local edits created/changed while this sync was in flight must survive
    // the snapshot and be pushed by the follow-up sync.
    const sentDeleteSet = new Set(sent.deletedSlugs);
    const keepDirty = (db.prepare("select * from products where dirty = 1").all() as Record<string, unknown>[])
      .map(mapProduct)
      .filter((product) => sent.productStamps[product.slug] !== product.updatedAt);
    const keepDeletes = (db.prepare("select slug from pending_deletes").all() as { slug: string }[])
      .map((row) => row.slug)
      .filter((slug) => !sentDeleteSet.has(slug));

    db.prepare("delete from products").run();
    const insertProduct = db.prepare(
      `insert into products
        (slug, name, sku, short_description, description, price, cost_price, regular_price, stock,
         on_sale, in_stock, featured, published, primary_category, categories, images, updated_at, dirty, synced_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const p of snapshot.products) {
      insertProduct.run(
        p.slug,
        p.name,
        p.sku ?? null,
        p.shortDescription ?? "",
        p.description ?? "",
        p.price ?? null,
        p.costPrice ?? null,
        p.regularPrice ?? null,
        p.stock ?? null,
        p.onSale ? 1 : 0,
        p.inStock ? 1 : 0,
        p.featured ? 1 : 0,
        p.published ? 1 : 0,
        p.primaryCategory ?? null,
        JSON.stringify(p.categories ?? []),
        JSON.stringify(p.images ?? []),
        p.updatedAt ?? now,
        0,
        now,
      );
    }
    for (const p of keepDirty) {
      insertProduct.run(
        p.slug,
        p.name,
        p.sku || null,
        p.shortDescription ?? "",
        p.description ?? "",
        p.price ?? null,
        p.costPrice ?? null,
        p.regularPrice ?? null,
        p.stock ?? null,
        p.onSale ? 1 : 0,
        p.inStock ? 1 : 0,
        p.featured ? 1 : 0,
        p.published ? 1 : 0,
        p.primaryCategory || null,
        JSON.stringify(p.categories ?? []),
        JSON.stringify(p.images ?? []),
        p.updatedAt || now,
        1,
        null,
      );
    }

    db.prepare("delete from categories").run();
    const insertCategory = db.prepare(
      "insert into categories (slug, name, blurb, position) values (?, ?, ?, ?)",
    );
    for (const c of snapshot.categories ?? []) {
      insertCategory.run(c.slug, c.name, c.blurb ?? "", c.position ?? 0);
    }

    db.prepare("delete from pending_deletes").run();
    const insertDelete = db.prepare("insert into pending_deletes (slug) values (?)");
    for (const slug of keepDeletes) insertDelete.run(slug);

    setSetting("lastPull", snapshot.serverTime);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
