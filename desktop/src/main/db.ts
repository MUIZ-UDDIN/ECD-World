import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  Category,
  LocalProduct,
  Order,
  OrderItem,
  OrderStatus,
  PendingSale,
  ProductInput,
  ProductsPage,
  SaleInput,
  Settings,
} from "../shared/types";

declare const __DEFAULT_SYNC_KEY__: string;

let db: DatabaseSync;
let dbFile = "";

export const ORDER_STATUSES: OrderStatus[] = [
  "new",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
];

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

  // Orders cache: create or migrate. Older versions dropped/omitted columns, so
  // reset the order cache and refetch everything once on upgrade.
  const orderCols = db.prepare("PRAGMA table_info(orders)").all() as { name: string }[];
  const hasOrdersTable = orderCols.length > 0;
  const needsOrdersReset =
    !hasOrdersTable ||
    !orderCols.some((column) => column.name === "channel") ||
    !orderCols.some((column) => column.name === "client_ref");
  if (hasOrdersTable && needsOrdersReset) {
    db.exec("DROP TABLE orders");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      reference TEXT,
      channel TEXT DEFAULT 'website',
      client_ref TEXT,
      status TEXT DEFAULT 'new',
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
    CREATE TABLE IF NOT EXISTS pending_order_status (
      id TEXT PRIMARY KEY, status TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS pending_sales (
      client_id TEXT PRIMARY KEY, payload TEXT, created_at TEXT
    );
  `);

  // Local PINs from older versions are no longer used (owner-managed logins now).
  db.exec("delete from meta where key in ('pin:owner', 'pin:manager')");
  if (needsOrdersReset) setSetting("lastPull", "");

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

/* -------------------------------------------------------------------- orders --- */

type OrderRow = {
  id: string;
  reference: string;
  channel: string | null;
  client_ref: string | null;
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
    channel: row.channel || "website",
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
  channel = "all",
  q = "",
}: { status?: string; channel?: string; q?: string } = {}): Order[] {
  const rows = db.prepare("select * from orders order by created_at desc").all() as unknown as OrderRow[];
  const term = q.trim().toLowerCase();
  return rows
    .map(mapOrder)
    .filter((order) => {
      if (status !== "all" && order.status !== status) return false;
      if (channel !== "all" && order.channel !== channel) return false;
      if (!term) return true;
      return [order.reference, order.customerName, order.phone, order.city]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
}

export function getOrder(id: string): Order | null {
  const row = db.prepare("select * from orders where id = ?").get(id) as OrderRow | undefined;
  return row ? mapOrder(row) : null;
}

export function getOrderByClientRef(clientRef: string): Order | null {
  const row = db.prepare("select * from orders where client_ref = ?").get(clientRef) as
    | OrderRow
    | undefined;
  return row ? mapOrder(row) : null;
}

export function setOrderStatus(id: string, status: OrderStatus) {
  if (!ORDER_STATUSES.includes(status)) return;
  const now = new Date().toISOString();
  db.prepare("update orders set status = ?, updated_at = ? where id = ?").run(status, now, id);
  db.prepare(
    `insert into pending_order_status (id, status, updated_at) values (?, ?, ?)
     on conflict(id) do update set status = excluded.status, updated_at = excluded.updated_at`,
  ).run(id, status, now);
}

export function pendingOrderUpdates(): { id: string; status: string; stamp: string }[] {
  return db
    .prepare("select id, status, coalesce(updated_at, '') as stamp from pending_order_status")
    .all() as unknown as { id: string; status: string; stamp: string }[];
}

export function clearSentOrderStatuses(sent: Record<string, string>) {
  const statement = db.prepare(
    "delete from pending_order_status where id = ? and coalesce(updated_at, '') = ?",
  );
  for (const [id, stamp] of Object.entries(sent)) statement.run(id, stamp);
}

/* ----------------------------------------------------------------- shop sales --- */

type PendingSaleRow = { client_id: string; payload: string; created_at: string };

export function pendingSales(): PendingSale[] {
  const rows = db
    .prepare("select client_id, payload, created_at from pending_sales order by created_at asc")
    .all() as unknown as PendingSaleRow[];
  return rows.flatMap((row) => {
    try {
      return [JSON.parse(row.payload) as PendingSale];
    } catch {
      return [];
    }
  });
}

export function removePendingSales(clientIds: string[]) {
  if (clientIds.length === 0) return;
  const statement = db.prepare("delete from pending_sales where client_id = ?");
  for (const id of clientIds) statement.run(id);
}

/**
 * Validates a counter sale against local stock, decrements tracked stock right
 * away and queues the sale for sync. Returns the pending sale payload.
 */
export function prepareLocalSale(
  input: SaleInput,
): { ok: true; sale: PendingSale } | { ok: false; error: string } {
  const rawItems = Array.isArray(input?.items) ? input.items : [];
  if (rawItems.length === 0) return { ok: false, error: "Add at least one product to the sale." };

  const merged = new Map<string, { quantity: number; unitPrice: number }>();
  for (const item of rawItems) {
    const slug = String(item?.slug ?? "");
    const quantity = Math.max(1, Math.min(99, Number.parseInt(String(item?.quantity ?? 1), 10) || 1));
    const unitPrice = Number(item?.unitPrice);
    if (!slug) return { ok: false, error: "A product in the sale is missing." };
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { ok: false, error: "Enter a valid price for every item." };
    }
    const current = merged.get(slug);
    if (current) {
      current.quantity += quantity;
    } else {
      merged.set(slug, { quantity, unitPrice: Math.round(unitPrice) });
    }
  }

  const lines: PendingSale["items"] = [];
  const updates: { slug: string; stock: number; inStock: number }[] = [];

  for (const [slug, entry] of merged) {
    const product = getProduct(slug);
    if (!product) return { ok: false, error: "A product in the sale no longer exists." };
    if (!product.inStock) return { ok: false, error: `${product.name} is out of stock.` };
    if (product.stock !== null && product.stock < entry.quantity) {
      return {
        ok: false,
        error: `${product.name} only has ${product.stock} left in stock.`,
      };
    }
    if (product.stock !== null) {
      const next = Math.max(0, product.stock - entry.quantity);
      updates.push({ slug, stock: next, inStock: next > 0 ? 1 : 0 });
    }
    lines.push({
      slug,
      name: product.name,
      quantity: entry.quantity,
      unitPrice: entry.unitPrice,
    });
  }

  const paymentMethod = ["Cash", "Card", "Online transfer"].includes(String(input.paymentMethod))
    ? String(input.paymentMethod)
    : "Cash";
  const now = new Date().toISOString();
  const sale: PendingSale = {
    clientId: randomUUID(),
    createdAt: now,
    paymentMethod,
    customerName: String(input.customerName ?? "").trim().slice(0, 120) || "Walk-in customer",
    phone: String(input.phone ?? "").trim().slice(0, 40),
    notes: String(input.notes ?? "").trim().slice(0, 1000),
    subtotal: lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    items: lines,
  };

  db.exec("BEGIN");
  try {
    const update = db.prepare(
      "update products set stock = ?, in_stock = ?, updated_at = ? where slug = ?",
    );
    for (const item of updates) update.run(item.stock, item.inStock, now, item.slug);
    db.prepare("insert into pending_sales (client_id, payload, created_at) values (?, ?, ?)").run(
      sale.clientId,
      JSON.stringify(sale),
      now,
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not save the sale on this PC." };
  }

  return { ok: true, sale };
}

/* ------------------------------------------------------------------ sync I/O --- */

export function hasPendingChanges(): boolean {
  const products = db.prepare("select count(*) as n from products where dirty = 1").get() as { n: number };
  const deletes = db.prepare("select count(*) as n from pending_deletes").get() as { n: number };
  const statuses = db.prepare("select count(*) as n from pending_order_status").get() as { n: number };
  const sales = db.prepare("select count(*) as n from pending_sales").get() as { n: number };
  return Number(products.n) + Number(deletes.n) + Number(statuses.n) + Number(sales.n) > 0;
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

type ServerOrder = {
  id: string;
  reference: string;
  channel?: string;
  clientRef?: string | null;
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
  items: OrderItem[];
};

export function applySnapshot(
  snapshot: {
    serverTime: string;
    products: ServerProduct[];
    categories: Category[];
    orders?: ServerOrder[];
  },
  sent: {
    productStamps: Record<string, string>;
    deletedSlugs: string[];
    orderStatusStamps: Record<string, string>;
  },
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

    // Merge orders (website + shop sales) into the local cache.
    const upsertOrder = db.prepare(
      `insert into orders
        (id, reference, channel, client_ref, status, customer_name, phone, city, address, notes,
         payment_method, subtotal, quote_count, created_at, updated_at, items)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict(id) do update set
         reference = excluded.reference, channel = excluded.channel, client_ref = excluded.client_ref,
         status = excluded.status, customer_name = excluded.customer_name, phone = excluded.phone,
         city = excluded.city, address = excluded.address, notes = excluded.notes,
         payment_method = excluded.payment_method, subtotal = excluded.subtotal,
         quote_count = excluded.quote_count, created_at = excluded.created_at,
         updated_at = excluded.updated_at, items = excluded.items`,
    );
    for (const order of snapshot.orders ?? []) {
      upsertOrder.run(
        order.id,
        order.reference,
        order.channel === "shop" ? "shop" : "website",
        order.clientRef ?? null,
        order.status,
        order.customerName,
        order.phone,
        order.city,
        order.address,
        order.notes ?? null,
        order.paymentMethod,
        order.subtotal,
        order.quoteCount,
        order.createdAt,
        order.updatedAt,
        JSON.stringify(order.items ?? []),
      );
    }

    // Clear only the status updates that were actually sent; keep any made while syncing.
    clearSentOrderStatuses(sent.orderStatusStamps);

    setSetting("lastPull", snapshot.serverTime);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
