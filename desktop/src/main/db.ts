import { DatabaseSync, backup } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import type {
  Category,
  DashboardStats,
  LocalProduct,
  Order,
  OrderStatus,
  ProductInput,
  ProductsPage,
  Settings,
} from "../shared/types";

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
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      reference TEXT,
      status TEXT,
      customer_name TEXT,
      phone TEXT,
      city TEXT,
      address TEXT,
      notes TEXT,
      payment_method TEXT,
      subtotal INTEGER DEFAULT 0,
      quote_count INTEGER DEFAULT 0,
      created_at TEXT,
      updated_at TEXT,
      items TEXT DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS pending_deletes (slug TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS pending_order_status (id TEXT PRIMARY KEY, status TEXT);
  `);

  if (getSetting("serverUrl") === null) setSetting("serverUrl", "https://ecd-world.vercel.app");
  if (getSetting("syncKey") === null) {
    setSetting("syncKey", typeof __DEFAULT_SYNC_KEY__ !== "undefined" ? __DEFAULT_SYNC_KEY__ : "");
  }
  if (getSetting("autoSync") === null) setSetting("autoSync", "1");

  // migration: order updates now carry a payment method too
  const pendingCols = db.prepare("PRAGMA table_info(pending_order_status)").all() as { name: string }[];
  if (!pendingCols.some((column) => column.name === "payment_method")) {
    db.exec("ALTER TABLE pending_order_status ADD COLUMN payment_method TEXT");
  }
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

export function updateSettings(
  patch: Partial<Pick<Settings, "serverUrl" | "syncKey" | "autoSync">>,
) {
  let endpointChanged = false;
  if (patch.serverUrl !== undefined) {
    const nextUrl = patch.serverUrl.trim().replace(/\/+$/, "");
    if (nextUrl !== getSetting("serverUrl")) endpointChanged = true;
    setSetting("serverUrl", nextUrl);
  }
  if (patch.syncKey !== undefined) {
    const nextKey = patch.syncKey.trim();
    if (nextKey !== getSetting("syncKey")) endpointChanged = true;
    setSetting("syncKey", nextKey);
  }
  if (patch.autoSync !== undefined) setSetting("autoSync", patch.autoSync ? "1" : "0");
  // force the next watcher tick to pick up the new endpoint/key
  if (endpointChanged) setSetting("lastRevision", "");
  return getSettings();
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

/* -------------------------------------------------------------------- orders --- */

type OrderRow = {
  id: string;
  reference: string;
  status: string;
  customer_name: string;
  phone: string;
  city: string;
  address: string;
  notes: string | null;
  payment_method: string;
  subtotal: number;
  quote_count: number;
  created_at: string;
  updated_at: string;
  items: string;
};

function mapOrder(row: OrderRow): Order {
  return {
    id: row.id,
    reference: row.reference,
    status: row.status as OrderStatus,
    customerName: row.customer_name,
    phone: row.phone,
    city: row.city,
    address: row.address,
    notes: row.notes,
    paymentMethod: row.payment_method,
    subtotal: row.subtotal,
    quoteCount: row.quote_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: JSON.parse(row.items ?? "[]"),
  };
}

export function listOrders({
  status = "all",
  q = "",
}: { status?: string; q?: string } = {}): Order[] {
  const rows = db.prepare("select * from orders order by created_at desc").all() as unknown as OrderRow[];
  const term = q.trim().toLowerCase();
  return rows
    .map(mapOrder)
    .filter((order) => {
      if (status !== "all" && order.status !== status) return false;
      if (!term) return true;
      return [order.reference, order.customerName, order.phone, order.city]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
}

export function setOrderUpdate(id: string, status: OrderStatus, paymentMethod: string) {
  const now = new Date().toISOString();
  db.prepare("update orders set status = ?, payment_method = ?, updated_at = ? where id = ?").run(
    status,
    paymentMethod,
    now,
    id,
  );
  db.prepare(
    `insert into pending_order_status (id, status, payment_method) values (?, ?, ?)
     on conflict(id) do update set status = excluded.status, payment_method = excluded.payment_method`,
  ).run(id, status, paymentMethod);
}

/* ------------------------------------------------------------------ sync I/O --- */

export function hasPendingChanges(): boolean {
  const products = db.prepare("select count(*) as n from products where dirty = 1").get() as { n: number };
  const deletes = db.prepare("select count(*) as n from pending_deletes").get() as { n: number };
  const updates = db.prepare("select count(*) as n from pending_order_status").get() as { n: number };
  return Number(products.n) + Number(deletes.n) + Number(updates.n) > 0;
}

export function dirtyProducts(): LocalProduct[] {
  return (db.prepare("select * from products where dirty = 1").all() as Record<string, unknown>[]).map(
    mapProduct,
  );
}

export function pendingDeletes(): string[] {
  return (db.prepare("select slug from pending_deletes").all() as { slug: string }[]).map((r) => r.slug);
}

export function pendingOrderUpdates(): { id: string; status?: string; paymentMethod?: string }[] {
  const rows = db
    .prepare("select id, status, payment_method from pending_order_status")
    .all() as unknown as { id: string; status: string | null; payment_method: string | null }[];
  return rows.map((row) => ({
    id: row.id,
    status: row.status ?? undefined,
    paymentMethod: row.payment_method ?? undefined,
  }));
}

export function clearPending() {
  db.prepare("update products set dirty = 0").run();
  db.prepare("delete from pending_deletes").run();
  db.prepare("delete from pending_order_status").run();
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

type ServerOrder = {
  id: string;
  reference: string;
  status: string;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  notes: string | null;
  paymentMethod: string;
  subtotal: number;
  quoteCount: number;
  createdAt: string;
  updatedAt: string;
  items: { id: string; productSlug: string; name: string; quantity: number; unitPrice: number | null }[];
};

export function applySnapshot(snapshot: {
  serverTime: string;
  products: ServerProduct[];
  categories: Category[];
  orders: ServerOrder[];
}) {
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.prepare("delete from products").run();
    const insertProduct = db.prepare(
      `insert into products
        (slug, name, sku, short_description, description, price, cost_price, regular_price, stock,
         on_sale, in_stock, featured, published, primary_category, categories, images, updated_at, dirty, synced_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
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
        now,
      );
    }

    db.prepare("delete from categories").run();
    const insertCategory = db.prepare(
      "insert into categories (slug, name, blurb, position) values (?, ?, ?, ?)",
    );
    for (const c of snapshot.categories ?? []) {
      insertCategory.run(c.slug, c.name, c.blurb ?? "", c.position ?? 0);
    }

    const upsertOrder = db.prepare(
      `insert into orders (id, reference, status, customer_name, phone, city, address, notes, payment_method, subtotal, quote_count, created_at, updated_at, items)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict(id) do update set
         reference = excluded.reference, status = excluded.status, customer_name = excluded.customer_name,
         phone = excluded.phone, city = excluded.city, address = excluded.address, notes = excluded.notes,
         payment_method = excluded.payment_method, subtotal = excluded.subtotal, quote_count = excluded.quote_count,
         created_at = excluded.created_at, updated_at = excluded.updated_at, items = excluded.items`,
    );
    for (const o of snapshot.orders ?? []) {
      upsertOrder.run(
        o.id,
        o.reference,
        o.status,
        o.customerName,
        o.phone,
        o.city,
        o.address,
        o.notes ?? null,
        o.paymentMethod,
        o.subtotal,
        o.quoteCount,
        o.createdAt,
        o.updatedAt,
        JSON.stringify(o.items ?? []),
      );
    }

    setSetting("lastPull", snapshot.serverTime);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/* ----------------------------------------------------------------- dashboard --- */

function dayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dashboardStats(): DashboardStats {
  const orders = listOrders();
  const products = db
    .prepare("select slug, name, cost_price, stock, in_stock from products")
    .all() as unknown as {
    slug: string;
    name: string;
    cost_price: number | null;
    stock: number | null;
    in_stock: number;
  }[];
  const costBySlug = new Map(products.map((p) => [p.slug, p.cost_price]));

  const activeStatuses = new Set(["new", "confirmed", "packed", "shipped"]);
  const counted = orders.filter((o) => o.status !== "cancelled");

  let revenue = 0;
  let cost = 0;
  let knownItems = 0;
  let totalItems = 0;
  const topMap = new Map<string, { name: string; slug: string; quantity: number; revenue: number }>();

  for (const order of counted) {
    revenue += order.subtotal;
    for (const item of order.items) {
      if (item.unitPrice === null) continue;
      totalItems += 1;
      const lineRevenue = item.unitPrice * item.quantity;
      const unitCost = costBySlug.get(item.productSlug);
      if (unitCost !== null && unitCost !== undefined) {
        cost += unitCost * item.quantity;
        knownItems += 1;
      }
      const existing = topMap.get(item.productSlug) ?? {
        name: item.name,
        slug: item.productSlug,
        quantity: 0,
        revenue: 0,
      };
      existing.quantity += item.quantity;
      existing.revenue += lineRevenue;
      topMap.set(item.productSlug, existing);
    }
  }

  const series: DashboardStats["series"] = [];
  const dayTotals = new Map<string, { revenue: number; orders: number }>();
  for (const order of counted) {
    const key = dayKey(new Date(order.createdAt));
    const entry = dayTotals.get(key) ?? { revenue: 0, orders: 0 };
    entry.revenue += order.subtotal;
    entry.orders += 1;
    dayTotals.set(key, entry);
  }
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - i);
    const key = dayKey(date);
    const entry = dayTotals.get(key) ?? { revenue: 0, orders: 0 };
    series.push({
      date: key,
      label: date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      revenue: entry.revenue,
      orders: entry.orders,
    });
  }

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthRevenue = counted
    .filter((o) => new Date(o.createdAt) >= monthStart)
    .reduce((sum, o) => sum + o.subtotal, 0);

  const lowStock = products
    .filter((p) => p.stock !== null && p.stock <= 5)
    .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0))
    .slice(0, 6)
    .map((p) => ({ slug: p.slug, name: p.name, stock: p.stock, inStock: Boolean(p.in_stock) }));

  return {
    revenue,
    cost,
    profit: revenue - cost,
    costCoverage: { known: knownItems, total: totalItems },
    orders: orders.length,
    activeOrders: orders.filter((o) => activeStatuses.has(o.status)).length,
    outOfStock: products.filter((p) => !p.in_stock).length,
    lowStockCount: products.filter((p) => p.stock !== null && p.stock <= 5).length,
    avgOrder: counted.length ? Math.round(revenue / counted.length) : 0,
    monthRevenue,
    series,
    topProducts: [...topMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    lowStock,
    recentOrders: orders.slice(0, 6),
  };
}

export async function exportBackup(destination: string) {
  await backup(db, destination);
}
