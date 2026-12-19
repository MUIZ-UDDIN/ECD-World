import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  CREDIT_PAYMENT_METHODS,
  EXPENSE_CATEGORIES,
  type Category,
  type CreditAccount,
  type CreditAccountInput,
  type CreditActionResult,
  type CreditData,
  type CreditInvoice,
  type CreditInvoiceInput,
  type CreditInvoiceItem,
  type CreditPayment,
  type CreditPaymentInput,
  type Expense,
  type ExpenseInput,
  type LocalProduct,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PendingSale,
  type ProductInput,
  type ProductsPage,
  type SaleInput,
  type Settings,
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
    CREATE TABLE IF NOT EXISTS pending_categories (
      slug TEXT PRIMARY KEY, name TEXT, blurb TEXT DEFAULT '', position INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS pending_deletes (slug TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY, client_ref TEXT, category TEXT, description TEXT DEFAULT '',
      amount INTEGER, worker TEXT DEFAULT '', created_at TEXT, pending INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS pending_expenses (
      client_id TEXT PRIMARY KEY, payload TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS credit_accounts (
      id TEXT PRIMARY KEY, client_ref TEXT, name TEXT, contact_name TEXT DEFAULT '',
      phone TEXT DEFAULT '', address TEXT DEFAULT '', notes TEXT DEFAULT '',
      created_at TEXT, updated_at TEXT, pending INTEGER DEFAULT 0,
      archived INTEGER DEFAULT 0, archived_at TEXT
    );
    CREATE TABLE IF NOT EXISTS credit_invoices (
      id TEXT PRIMARY KEY, client_ref TEXT, reference TEXT, account_id TEXT, worker TEXT DEFAULT '',
      notes TEXT DEFAULT '', subtotal INTEGER DEFAULT 0, created_at TEXT, items TEXT DEFAULT '[]',
      pending INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS credit_invoice_items (
      id TEXT PRIMARY KEY, client_ref TEXT, invoice_id TEXT, account_id TEXT,
      product_slug TEXT, name TEXT, quantity INTEGER DEFAULT 1, unit_price INTEGER DEFAULT 0,
      paid_amount INTEGER DEFAULT 0, position INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS credit_payments (
      id TEXT PRIMARY KEY, client_ref TEXT, account_id TEXT, worker TEXT DEFAULT '',
      amount INTEGER DEFAULT 0, method TEXT DEFAULT 'Cash', note TEXT DEFAULT '',
      created_at TEXT, pending INTEGER DEFAULT 0, allocations TEXT DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS pending_credit_accounts (
      client_id TEXT PRIMARY KEY, payload TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS pending_credit_invoices (
      client_id TEXT PRIMARY KEY, payload TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS pending_credit_payments (
      client_id TEXT PRIMARY KEY, payload TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS pending_credit_account_archives (
      client_id TEXT PRIMARY KEY, payload TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS expense_categories (
      name TEXT PRIMARY KEY, position INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS pending_expense_categories (
      name TEXT PRIMARY KEY, action TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS credit_payment_methods (
      name TEXT PRIMARY KEY, position INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS pending_credit_payment_methods (
      name TEXT PRIMARY KEY, action TEXT, created_at TEXT
    );
  `);

  // Additive migrations for SQLite files created by older app versions.
  const ensureColumn = (table: string, column: string, definition: string) => {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (columns.length > 0 && !columns.some((item) => item.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };
  ensureColumn("credit_accounts", "archived", "INTEGER DEFAULT 0");
  ensureColumn("credit_accounts", "archived_at", "TEXT");
  ensureColumn("credit_payments", "allocations", "TEXT DEFAULT '[]'");

  const expenseCategoryCount = db
    .prepare("select count(*) as n from expense_categories")
    .get() as { n: number };
  if (Number(expenseCategoryCount.n) === 0) {
    const insertCategory = db.prepare(
      "insert into expense_categories (name, position) values (?, ?)",
    );
    EXPENSE_CATEGORIES.forEach((name, index) => insertCategory.run(name, index + 1));
  }

  const creditMethodCount = db
    .prepare("select count(*) as n from credit_payment_methods")
    .get() as { n: number };
  if (Number(creditMethodCount.n) === 0) {
    const insertMethod = db.prepare(
      "insert into credit_payment_methods (name, position) values (?, ?)",
    );
    CREDIT_PAYMENT_METHODS.forEach((name, index) => insertMethod.run(name, index + 1));
  }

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
  category = "",
  page = 1,
  pageSize = 12,
}: {
  q?: string;
  category?: string;
  page?: number;
  pageSize?: number;
}): ProductsPage {
  const term = `%${q.trim().toLowerCase()}%`;
  const hasQuery = q.trim().length > 0;
  const where = hasQuery
    ? "where lower(name) like ? or lower(slug) like ? or lower(coalesce(sku, '')) like ?"
    : "";
  const params = hasQuery ? [term, term, term] : [];
  const safePage = Math.max(1, page);
  const allTotal = Number(
    (db.prepare("select count(*) as n from products").get() as { n: number }).n,
  );
  if (category.trim()) {
    const all = (db
      .prepare(`select * from products ${where} order by name collate nocase asc`)
      .all(...params) as Record<string, unknown>[])
      .map(mapProduct)
      .filter(
        (product) =>
          product.categories.includes(category) ||
          product.primaryCategory === category,
      );
    return {
      items: all.slice((safePage - 1) * pageSize, safePage * pageSize),
      total: all.length,
      allTotal,
      page: safePage,
      pageSize,
    };
  }
  const totalRow = db.prepare(`select count(*) as n from products ${where}`).get(...params) as {
    n: number;
  };
  const rows = db
    .prepare(`select * from products ${where} order by name collate nocase asc limit ? offset ?`)
    .all(...params, pageSize, (safePage - 1) * pageSize) as Record<string, unknown>[];
  return { items: rows.map(mapProduct), total: Number(totalRow.n), allTotal, page: safePage, pageSize };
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
  const initialSku = input.sku?.trim() ? input.sku.trim() : suggestSku(input.name.trim(), slug);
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
    initialSku,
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
  const rows = db
    .prepare("select slug, name, blurb, position from categories order by position asc, name collate nocase asc")
    .all() as unknown as Category[];
  const products = db.prepare("select categories, primary_category from products").all() as {
    categories: string;
    primary_category: string | null;
  }[];
  const counts = new Map<string, number>();
  for (const product of products) {
    let slugs: string[] = [];
    try {
      slugs = JSON.parse(product.categories || "[]");
    } catch {
      slugs = [];
    }
    if (product.primary_category && !slugs.includes(product.primary_category)) {
      slugs.push(product.primary_category);
    }
    for (const slug of new Set(slugs)) {
      counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
  }
  return rows.map((row) => ({ ...row, count: counts.get(row.slug) ?? 0 }));
}

export function createCategory(
  name: string,
  blurb = "",
): CreditActionResult<Category> {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!clean) return { ok: false, error: "Enter a collection name." };
  const slug = slugify(clean);
  if (!slug) return { ok: false, error: "Use letters or numbers in the collection name." };
  const existing = db.prepare("select 1 as x from categories where slug = ?").get(slug);
  if (existing) return { ok: false, error: "That collection already exists." };
  const max = db.prepare("select coalesce(max(position), 0) as n from categories").get() as {
    n: number;
  };
  const position = Number(max.n) + 1;
  const cleanBlurb = blurb.trim().slice(0, 240);
  db.prepare("insert into categories (slug, name, blurb, position) values (?, ?, ?, ?)").run(
    slug,
    clean,
    cleanBlurb,
    position,
  );
  db.prepare(
    `insert into pending_categories (slug, name, blurb, position) values (?, ?, ?, ?)
     on conflict(slug) do update set name = excluded.name, blurb = excluded.blurb, position = excluded.position`,
  ).run(slug, clean, cleanBlurb, position);
  return { ok: true, data: { slug, name: clean, blurb: cleanBlurb, position, count: 0 } };
}

export function pendingCategories(): { slug: string; name: string; blurb: string; position: number }[] {
  return db
    .prepare("select slug, name, blurb, position from pending_categories")
    .all() as unknown as { slug: string; name: string; blurb: string; position: number }[];
}

export function pendingCategorySlugs(): string[] {
  return pendingCategories().map((item) => item.slug);
}

export function clearSentCategories(slugs: string[]) {
  const statement = db.prepare("delete from pending_categories where slug = ?");
  for (const slug of slugs) statement.run(slug);
}

/** Next available ECD-XX-001 style SKU based on the product name. */
export function suggestSku(name: string, excludeSlug = ""): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const prefix = !words.length
    ? "ITEM"
    : words.length === 1
      ? words[0].slice(0, 3)
      : words
          .slice(0, 3)
          .map((word) => word[0])
          .join("");
  const rows = db
    .prepare("select sku from products where sku is not null and slug != ?")
    .all(excludeSlug) as { sku: string }[];
  const used = new Set(rows.map((row) => row.sku.toLowerCase()));
  for (let n = 1; n <= 9999; n += 1) {
    const candidate = `ECD-${prefix}-${String(n).padStart(3, "0")}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `ECD-${prefix}-${Date.now().toString().slice(-4)}`;
}

export function saveProductPricing(
  slug: string,
  price: number | null,
  costPrice: number | null,
): LocalProduct {
  const safePrice = price === null ? null : Math.max(0, Math.round(price));
  const safeCost = costPrice === null ? null : Math.max(0, Math.round(costPrice));
  db.prepare(
    "update products set price = ?, cost_price = ?, updated_at = ?, dirty = 1 where slug = ?",
  ).run(safePrice, safeCost, new Date().toISOString(), slug);
  const product = getProduct(slug);
  if (!product) throw new Error("Product not found.");
  return product;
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

/* ---------------------------------------------------------------- expenses --- */

type ExpenseRow = {
  id: string;
  client_ref: string | null;
  category: string;
  description: string;
  amount: number;
  worker: string;
  created_at: string;
  pending: number;
};

function mapExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    clientRef: row.client_ref,
    category: row.category,
    description: row.description,
    amount: Number(row.amount),
    worker: row.worker,
    createdAt: row.created_at,
    pending: Boolean(row.pending),
  };
}

export function listExpenses(): Expense[] {
  const rows = db
    .prepare("select * from expenses order by created_at desc, rowid desc")
    .all() as unknown as ExpenseRow[];
  return rows.map(mapExpense);
}

export function listExpenseCategories(): string[] {
  return (db.prepare("select name from expense_categories order by position asc, name collate nocase asc").all() as {
    name: string;
  }[]).map((row) => row.name);
}

export function addExpenseCategoryLocal(rawName: string): CreditActionResult<string> {
  const name = rawName.trim().replace(/\s+/g, " ").slice(0, 40);
  if (name.length < 2) return { ok: false, error: "Category name must be at least 2 characters." };
  const existing = db.prepare("select name from expense_categories where lower(name) = lower(?)").get(name) as
    | { name: string }
    | undefined;
  if (existing) return { ok: false, error: "That category already exists." };
  const max = db.prepare("select coalesce(max(position), 0) as n from expense_categories").get() as { n: number };
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.prepare("insert into expense_categories (name, position) values (?, ?)").run(name, Number(max.n) + 1);
    db.prepare(
      `insert into pending_expense_categories (name, action, created_at) values (?, 'add', ?)
       on conflict(name) do update set action = 'add', created_at = excluded.created_at`,
    ).run(name, now);
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not save the category." };
  }
  return { ok: true, data: name };
}

export function removeExpenseCategoryLocal(rawName: string): CreditActionResult<null> {
  const name = rawName.trim();
  if (!name) return { ok: false, error: "Missing category." };
  const count = (db.prepare("select count(*) as n from expense_categories").get() as { n: number }).n;
  if (Number(count) <= 1) return { ok: false, error: "Keep at least one expense category." };
  const row = db.prepare("select name from expense_categories where lower(name) = lower(?)").get(name) as
    | { name: string }
    | undefined;
  if (!row) return { ok: false, error: "Category not found." };
  const pendingAdd = db
    .prepare("select action from pending_expense_categories where name = ? and action = 'add'")
    .get(row.name);
  db.exec("BEGIN");
  try {
    db.prepare("delete from expense_categories where name = ?").run(row.name);
    if (pendingAdd) {
      db.prepare("delete from pending_expense_categories where name = ?").run(row.name);
    } else {
      db.prepare(
        `insert into pending_expense_categories (name, action, created_at) values (?, 'remove', ?)
         on conflict(name) do update set action = 'remove', created_at = excluded.created_at`,
      ).run(row.name, new Date().toISOString());
    }
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not remove the category." };
  }
  return { ok: true, data: null };
}

export function pendingExpenseCategoryOps(): { added: string[]; removed: string[] } {
  const rows = db.prepare("select name, action from pending_expense_categories order by created_at asc").all() as {
    name: string;
    action: string;
  }[];
  return {
    added: rows.filter((row) => row.action === "add").map((row) => row.name),
    removed: rows.filter((row) => row.action === "remove").map((row) => row.name),
  };
}

export function clearSentExpenseCategoryOps(added: string[], removed: string[]) {
  const statement = db.prepare(
    "delete from pending_expense_categories where name = ? and action = ?",
  );
  for (const name of added) statement.run(name, "add");
  for (const name of removed) statement.run(name, "remove");
}

/* ------------------------------------------------- credit payment methods --- */

export function listCreditPaymentMethods(): string[] {
  return (
    db
      .prepare(
        "select name from credit_payment_methods order by position asc, name collate nocase asc",
      )
      .all() as { name: string }[]
  ).map((row) => row.name);
}

export function addCreditPaymentMethodLocal(
  rawName: string,
): CreditActionResult<string> {
  const name = rawName.trim().replace(/\s+/g, " ").slice(0, 40);
  if (name.length < 2) {
    return { ok: false, error: "Payment method must be at least 2 characters." };
  }
  const existing = db
    .prepare("select name from credit_payment_methods where lower(name) = lower(?)")
    .get(name) as { name: string } | undefined;
  if (existing) return { ok: false, error: "That payment method already exists." };
  const max = db
    .prepare("select coalesce(max(position), 0) as n from credit_payment_methods")
    .get() as { n: number };
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.prepare("insert into credit_payment_methods (name, position) values (?, ?)").run(
      name,
      Number(max.n) + 1,
    );
    db.prepare(
      `insert into pending_credit_payment_methods (name, action, created_at) values (?, 'add', ?)
       on conflict(name) do update set action = 'add', created_at = excluded.created_at`,
    ).run(name, now);
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not save the payment method." };
  }
  return { ok: true, data: name };
}

export function removeCreditPaymentMethodLocal(
  rawName: string,
): CreditActionResult<null> {
  const name = rawName.trim();
  if (!name) return { ok: false, error: "Missing payment method." };
  const count = (
    db.prepare("select count(*) as n from credit_payment_methods").get() as { n: number }
  ).n;
  if (Number(count) <= 1) {
    return { ok: false, error: "Keep at least one payment method." };
  }
  const row = db
    .prepare("select name from credit_payment_methods where lower(name) = lower(?)")
    .get(name) as { name: string } | undefined;
  if (!row) return { ok: false, error: "Payment method not found." };
  db.exec("BEGIN");
  try {
    db.prepare("delete from credit_payment_methods where name = ?").run(row.name);
    // Always queue a remove (even if an add was still pending): the add may
    // already be in flight to the server, and removing an unknown method is
    // harmless server-side.
    db.prepare(
      `insert into pending_credit_payment_methods (name, action, created_at) values (?, 'remove', ?)
       on conflict(name) do update set action = 'remove', created_at = excluded.created_at`,
    ).run(row.name, new Date().toISOString());
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not remove the payment method." };
  }
  return { ok: true, data: null };
}

export function pendingCreditPaymentMethodOps(): {
  added: string[];
  removed: string[];
} {
  const rows = db
    .prepare("select name, action from pending_credit_payment_methods order by created_at asc")
    .all() as { name: string; action: string }[];
  return {
    added: rows.filter((row) => row.action === "add").map((row) => row.name),
    removed: rows.filter((row) => row.action === "remove").map((row) => row.name),
  };
}

export function clearSentCreditPaymentMethodOps(added: string[], removed: string[]) {
  const statement = db.prepare(
    "delete from pending_credit_payment_methods where name = ? and action = ?",
  );
  for (const name of added) statement.run(name, "add");
  for (const name of removed) statement.run(name, "remove");
}

export function createExpense(
  input: ExpenseInput,
  worker: string,
): { ok: boolean; error?: string; expense?: Expense } {
  const category = String(input?.category ?? "").trim();
  if (!listExpenseCategories().some((name) => name.toLowerCase() === category.toLowerCase())) {
    return { ok: false, error: "Pick a valid expense category." };
  }
  const amount = Math.min(
    9_999_999,
    Number.parseInt(String(input?.amount ?? "").replace(/[^\d]/g, ""), 10) || 0,
  );
  if (amount <= 0) return { ok: false, error: "Enter an amount above zero." };
  const description = String(input?.description ?? "").trim().slice(0, 300);
  const clientRef = randomUUID();
  const now = new Date().toISOString();
  const payload = { clientRef, category, description, amount, createdAt: now };
  db.exec("BEGIN");
  try {
    db.prepare(
      `insert into expenses (id, client_ref, category, description, amount, worker, created_at, pending)
       values (?, ?, ?, ?, ?, ?, ?, 1)`,
    ).run(clientRef, clientRef, category, description, amount, worker, now);
    db.prepare(
      "insert into pending_expenses (client_id, payload, created_at) values (?, ?, ?)",
    ).run(clientRef, JSON.stringify(payload), now);
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not save the expense on this PC." };
  }
  return {
    ok: true,
    expense: {
      id: clientRef,
      clientRef,
      category,
      description,
      amount,
      worker,
      createdAt: now,
      pending: true,
    },
  };
}

export function pendingExpenses(): {
  clientRef: string;
  category: string;
  description: string;
  amount: number;
  createdAt: string;
}[] {
  const rows = db
    .prepare("select payload from pending_expenses order by created_at asc")
    .all() as { payload: string }[];
  return rows.flatMap((row) => {
    try {
      return [JSON.parse(row.payload)];
    } catch {
      return [];
    }
  });
}

export function clearSentExpenses(ids: string[]) {
  const statement = db.prepare("delete from pending_expenses where client_id = ?");
  for (const id of ids) statement.run(id);
}

/* ------------------------------------------------------------------ credit --- */

type CreditAccountRow = {
  id: string;
  client_ref: string | null;
  name: string;
  contact_name: string;
  phone: string;
  address: string;
  notes: string;
  created_at: string;
  updated_at: string;
  pending: number;
  archived: number;
  archived_at: string | null;
};

type CreditItemRow = {
  id: string;
  client_ref: string | null;
  invoice_id: string;
  account_id: string;
  product_slug: string;
  name: string;
  quantity: number;
  unit_price: number;
  paid_amount: number;
  position: number;
};

type CreditInvoiceRow = {
  id: string;
  client_ref: string | null;
  reference: string;
  account_id: string;
  worker: string;
  notes: string;
  subtotal: number;
  created_at: string;
  items: string;
  pending: number;
};

type CreditPaymentRow = {
  id: string;
  client_ref: string | null;
  account_id: string;
  worker: string;
  amount: number;
  method: string;
  note: string;
  created_at: string;
  pending: number;
  allocations: string;
};

function readJson<T>(value: string | null | undefined, fallback: T): T {
  try {
    return JSON.parse(value || "") as T;
  } catch {
    return fallback;
  }
}

export function listCreditData(): CreditData {
  const accountRows = db
    .prepare("select * from credit_accounts order by name collate nocase asc")
    .all() as unknown as CreditAccountRow[];
  const invoiceRows = db
    .prepare("select * from credit_invoices order by created_at desc, rowid desc")
    .all() as unknown as CreditInvoiceRow[];
  const itemRows = db
    .prepare("select * from credit_invoice_items order by invoice_id asc, position asc, rowid asc")
    .all() as unknown as CreditItemRow[];
  const paymentRows = db
    .prepare("select * from credit_payments order by created_at desc, rowid desc")
    .all() as unknown as CreditPaymentRow[];

  const alias = new Map<string, string>();
  for (const row of accountRows) {
    alias.set(row.id, row.id);
    if (row.client_ref) alias.set(row.client_ref, row.id);
  }
  const resolve = (id: string) => alias.get(id) ?? id;

  const itemsByInvoice = new Map<string, CreditInvoiceItem[]>();
  for (const row of itemRows) {
    const list = itemsByInvoice.get(row.invoice_id) ?? [];
    list.push({
      id: row.id,
      clientRef: row.client_ref,
      productSlug: row.product_slug,
      name: row.name,
      quantity: Number(row.quantity),
      unitPrice: Number(row.unit_price),
      paidAmount: Number(row.paid_amount),
      position: Number(row.position),
    });
    itemsByInvoice.set(row.invoice_id, list);
  }

  const invoices: CreditInvoice[] = invoiceRows.map((row) => {
    const storedItems = itemsByInvoice.get(row.id);
    const fallbackItems = readJson<CreditInvoiceItem[]>(row.items, []);
    const items = storedItems?.length
      ? storedItems
      : fallbackItems.map((item, index) => ({
          ...item,
          id: `${row.id}:${index}`,
          clientRef: item.clientRef ?? `${row.id}:${index}`,
          paidAmount: item.paidAmount ?? 0,
          position: index,
        }));
    return {
      id: row.id,
      clientRef: row.client_ref,
      reference: row.reference,
      accountId: resolve(row.account_id),
      worker: row.worker,
      notes: row.notes,
      subtotal: Number(row.subtotal),
      createdAt: row.created_at,
      items,
      pending: Boolean(row.pending),
    };
  });
  const payments: CreditPayment[] = paymentRows.map((row) => ({
    id: row.id,
    clientRef: row.client_ref,
    accountId: resolve(row.account_id),
    worker: row.worker,
    amount: Number(row.amount),
    method: row.method,
    note: row.note,
    createdAt: row.created_at,
    allocations: readJson<CreditPayment["allocations"]>(row.allocations, []),
    pending: Boolean(row.pending),
  }));

  const balances = new Map<string, number>();
  for (const invoice of invoices) {
    balances.set(invoice.accountId, (balances.get(invoice.accountId) ?? 0) + invoice.subtotal);
  }
  for (const payment of payments) {
    balances.set(payment.accountId, (balances.get(payment.accountId) ?? 0) - payment.amount);
  }

  const accounts: CreditAccount[] = accountRows.map((row) => ({
    id: row.id,
    clientRef: row.client_ref,
    name: row.name,
    contactName: row.contact_name,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
    archived: Boolean(row.archived),
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    balance: balances.get(row.id) ?? 0,
    pending: Boolean(row.pending),
  }));

  return { accounts, invoices, payments };
}

function creditAccountLookup(accountId: string): CreditAccountRow | null {
  const row = db
    .prepare("select * from credit_accounts where id = ? or client_ref = ? limit 1")
    .get(accountId, accountId) as CreditAccountRow | undefined;
  return row ?? null;
}

export function createCreditAccount(
  input: CreditAccountInput,
): CreditActionResult<CreditAccount> {
  const name = String(input?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (!name) return { ok: false, error: "Enter the account or company name." };
  const existing = db
    .prepare("select id from credit_accounts where lower(name) = lower(?) limit 1")
    .get(name) as { id: string } | undefined;
  if (existing) return { ok: false, error: "An account with that name already exists." };
  const clientRef = randomUUID();
  const now = new Date().toISOString();
  const account: CreditAccount = {
    id: clientRef,
    clientRef,
    name,
    contactName: String(input?.contactName ?? "").trim().slice(0, 100),
    phone: String(input?.phone ?? "").trim().slice(0, 40),
    address: String(input?.address ?? "").trim().slice(0, 300),
    notes: String(input?.notes ?? "").trim().slice(0, 1000),
    archived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    balance: 0,
    pending: true,
  };
  const payload = {
    clientRef,
    name: account.name,
    contactName: account.contactName,
    phone: account.phone,
    address: account.address,
    notes: account.notes,
  };
  db.exec("BEGIN");
  try {
    db.prepare(
      `insert into credit_accounts
        (id, client_ref, name, contact_name, phone, address, notes, created_at, updated_at, pending)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    ).run(
      account.id,
      clientRef,
      account.name,
      account.contactName,
      account.phone,
      account.address,
      account.notes,
      now,
      now,
    );
    db.prepare(
      "insert into pending_credit_accounts (client_id, payload, created_at) values (?, ?, ?)",
    ).run(clientRef, JSON.stringify(payload), now);
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not save the account on this PC." };
  }
  return { ok: true, data: account };
}

export function createCreditInvoice(
  input: CreditInvoiceInput,
  worker: string,
): CreditActionResult<CreditInvoice> {
  const accountRow = creditAccountLookup(String(input?.accountId ?? ""));
  if (!accountRow) return { ok: false, error: "Pick a credit account first." };
  const rawItems = Array.isArray(input?.items) ? input.items : [];
  if (rawItems.length === 0) return { ok: false, error: "Add at least one product to the invoice." };

  const merged = new Map<string, { quantity: number; unitPrice: number }>();
  for (const item of rawItems) {
    const slug = String(item?.slug ?? "");
    if (!slug) return { ok: false, error: "A product in the invoice is missing." };
    const quantity = Math.max(1, Math.min(99, Number.parseInt(String(item?.quantity ?? 1), 10) || 1));
    const unitPrice = Number(item?.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { ok: false, error: "Enter a valid rate for every item." };
    }
    const existing = merged.get(slug);
    if (existing) existing.quantity += quantity;
    else merged.set(slug, { quantity, unitPrice: Math.round(unitPrice) });
  }

  const lines: CreditInvoiceItem[] = [];
  const stockUpdates: { slug: string; stock: number; inStock: number }[] = [];
  for (const [slug, entry] of merged) {
    const product = getProduct(slug);
    if (!product) return { ok: false, error: "A product in the invoice no longer exists." };
    if (!product.inStock) return { ok: false, error: `${product.name} is out of stock.` };
    if (product.stock !== null && product.stock < entry.quantity) {
      return { ok: false, error: `${product.name} only has ${product.stock} left in stock.` };
    }
    if (product.stock !== null) {
      const next = Math.max(0, product.stock - entry.quantity);
      stockUpdates.push({ slug, inStock: next > 0 ? 1 : 0, stock: next });
    }
    lines.push({
      clientRef: randomUUID(),
      productSlug: slug,
      name: product.name,
      quantity: entry.quantity,
      unitPrice: entry.unitPrice,
      paidAmount: 0,
      position: lines.length,
    });
  }

  const clientRef = randomUUID();
  const now = new Date().toISOString();
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const notes = String(input?.notes ?? "").trim().slice(0, 1000);
  const reference = `CR-PENDING-${clientRef.slice(0, 4).toUpperCase()}`;
  const canonicalAccountId = accountRow.id;
  const payload = {
    clientRef,
    accountRef: canonicalAccountId,
    items: lines.map((line) => ({
      clientRef: line.clientRef,
      slug: line.productSlug,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
    })),
    notes,
    createdAt: now,
  };

  db.exec("BEGIN");
  try {
    const update = db.prepare("update products set stock = ?, in_stock = ?, updated_at = ? where slug = ?");
    for (const item of stockUpdates) update.run(item.stock, item.inStock, now, item.slug);
    db.prepare(
      `insert into credit_invoices
        (id, client_ref, reference, account_id, worker, notes, subtotal, created_at, items, pending)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    ).run(
      clientRef,
      clientRef,
      reference,
      canonicalAccountId,
      worker,
      notes,
      subtotal,
      now,
      JSON.stringify(lines),
    );
    const insertItem = db.prepare(
      `insert into credit_invoice_items
        (id, client_ref, invoice_id, account_id, product_slug, name, quantity, unit_price, paid_amount, position)
       values (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    );
    for (const line of lines) {
      insertItem.run(
        line.clientRef!,
        line.clientRef!,
        clientRef,
        canonicalAccountId,
        line.productSlug,
        line.name,
        line.quantity,
        line.unitPrice,
        line.position ?? 0,
      );
    }
    db.prepare(
      "insert into pending_credit_invoices (client_id, payload, created_at) values (?, ?, ?)",
    ).run(clientRef, JSON.stringify(payload), now);
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not save the credit invoice on this PC." };
  }
  return {
    ok: true,
    data: {
      id: clientRef,
      clientRef,
      reference,
      accountId: canonicalAccountId,
      worker,
      notes,
      subtotal,
      createdAt: now,
      items: lines,
      pending: true,
    },
  };
}

export function recordCreditPayment(
  input: CreditPaymentInput,
  worker: string,
): CreditActionResult<CreditPayment> {
  const accountRow = creditAccountLookup(String(input?.accountId ?? ""));
  if (!accountRow) return { ok: false, error: "Pick a credit account first." };
  if (Boolean(accountRow.archived)) return { ok: false, error: "This account was removed." };
  const amount = Math.min(
    9_999_999,
    Number.parseInt(String(input?.amount ?? "").replace(/[^\d]/g, ""), 10) || 0,
  );
  if (amount <= 0) return { ok: false, error: "Enter an amount above zero." };
  const methods = listCreditPaymentMethods();
  const requestedMethod = String(input?.method ?? "").trim().toLowerCase();
  const method =
    methods.find((name) => name.toLowerCase() === requestedMethod) ?? methods[0] ?? "Cash";
  const note = String(input?.note ?? "").trim().slice(0, 300);
  const requestedRefs = (Array.isArray(input?.itemRefs) ? input.itemRefs : [])
    .map((ref) => String(ref).trim())
    .filter(Boolean)
    .slice(0, 200);
  const clientRef = randomUUID();
  const now = new Date().toISOString();

  const itemRows = db
    .prepare(
      `select i.*, inv.created_at as invoice_created_at, inv.rowid as invoice_rowid
       from credit_invoice_items i
       join credit_invoices inv on inv.id = i.invoice_id
       where inv.account_id = ? or inv.account_id = ?
       order by inv.created_at asc, inv.rowid asc, i.position asc, i.rowid asc`,
    )
    .all(accountRow.id, accountRow.client_ref ?? accountRow.id) as unknown as (CreditItemRow & {
    invoice_created_at: string;
    invoice_rowid: number;
  })[];
  const outstanding = itemRows
    .map((row) => ({
      ...row,
      due: Math.max(0, Number(row.unit_price) * Number(row.quantity) - Number(row.paid_amount)),
    }))
    .filter((row) => row.due > 0);
  const selected = new Set(requestedRefs);
  const targets = selected.size
    ? outstanding.filter(
        (row) => selected.has(row.id) || (row.client_ref ? selected.has(row.client_ref) : false),
      )
    : outstanding;

  let remaining = amount;
  const allocations: { itemId: string; itemRef: string; itemName: string; amount: number }[] = [];
  const allocate = (list: typeof outstanding) => {
    for (const item of list) {
      if (remaining <= 0) break;
      if (allocations.some((entry) => entry.itemId === item.id)) continue;
      const take = Math.min(item.due, remaining);
      if (take <= 0) continue;
      allocations.push({
        itemId: item.id,
        itemRef: item.client_ref ?? item.id,
        itemName: item.name,
        amount: take,
      });
      remaining -= take;
    }
  };
  allocate(targets);
  if (remaining > 0) allocate(outstanding);
  const canonicalSelected = requestedRefs.map((ref) => {
    const match = itemRows.find((row) => row.id === ref || row.client_ref === ref);
    return match ? match.client_ref ?? match.id : ref;
  });
  const payload = {
    clientRef,
    accountRef: accountRow.client_ref ?? accountRow.id,
    amount,
    method,
    note,
    itemRefs: canonicalSelected,
    allocations: allocations.map((item) => ({
      itemRef: item.itemRef,
      itemName: item.itemName,
      amount: item.amount,
    })),
    createdAt: now,
  };
  db.exec("BEGIN");
  try {
    const updateItem = db.prepare(
      "update credit_invoice_items set paid_amount = paid_amount + ? where id = ?",
    );
    for (const allocation of allocations) {
      updateItem.run(allocation.amount, allocation.itemId);
    }
    db.prepare(
      `insert into credit_payments
        (id, client_ref, account_id, worker, amount, method, note, created_at, pending, allocations)
       values (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).run(
      clientRef,
      clientRef,
      accountRow.id,
      worker,
      amount,
      method,
      note,
      now,
      JSON.stringify(allocations),
    );
    db.prepare(
      "insert into pending_credit_payments (client_id, payload, created_at) values (?, ?, ?)",
    ).run(clientRef, JSON.stringify(payload), now);
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not save the payment on this PC." };
  }
  return {
    ok: true,
    data: {
      id: clientRef,
      clientRef,
      accountId: accountRow.id,
      worker,
      amount,
      method,
      note,
      createdAt: now,
      allocations,
      pending: true,
    },
  };
}

export function archiveCreditAccount(
  accountId: string,
  archived = true,
): CreditActionResult<null> {
  const account = creditAccountLookup(accountId);
  if (!account) return { ok: false, error: "Credit account not found." };
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.prepare(
      "update credit_accounts set archived = ?, archived_at = ?, pending = 1 where id = ?",
    ).run(archived ? 1 : 0, archived ? now : null, account.id);
    db.prepare(
      "insert into pending_credit_account_archives (client_id, payload, created_at) values (?, ?, ?)",
    ).run(
      randomUUID(),
      JSON.stringify({ accountRef: account.client_ref ?? account.id, archived }),
      now,
    );
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    return { ok: false, error: "Could not update the credit account." };
  }
  return { ok: true, data: null };
}

function pendingPayloads<T>(table: string): T[] {
  const rows = db.prepare(`select payload from ${table} order by created_at asc`).all() as {
    payload: string;
  }[];
  return rows.flatMap((row) => {
    try {
      return [JSON.parse(row.payload) as T];
    } catch {
      return [];
    }
  });
}

function pendingPayloadRows<T>(table: string): { clientId: string; payload: T }[] {
  const rows = db.prepare(`select client_id, payload from ${table} order by created_at asc`).all() as {
    client_id: string;
    payload: string;
  }[];
  return rows.flatMap((row) => {
    try {
      return [{ clientId: row.client_id, payload: JSON.parse(row.payload) as T }];
    } catch {
      return [];
    }
  });
}

function clearPendingIds(table: string, ids: string[]) {
  const statement = db.prepare(`delete from ${table} where client_id = ?`);
  for (const id of ids) statement.run(id);
}

export function pendingCreditAccounts() {
  return pendingPayloads<{
    clientRef: string;
    name: string;
    contactName: string;
    phone: string;
    address: string;
    notes: string;
  }>("pending_credit_accounts");
}

export function pendingCreditInvoices() {
  return pendingPayloads<{
    clientRef: string;
    accountRef: string;
    items: { clientRef?: string; slug: string; quantity: number; unitPrice: number }[];
    notes: string;
    createdAt: string;
  }>("pending_credit_invoices");
}

export function pendingCreditPayments() {
  return pendingPayloads<{
    clientRef: string;
    accountRef: string;
    amount: number;
    method: string;
    note: string;
    itemRefs?: string[];
    createdAt: string;
  }>("pending_credit_payments");
}

export function pendingCreditAccountArchives() {
  return pendingPayloads<{ accountRef: string; archived: boolean }>(
    "pending_credit_account_archives",
  );
}

export function pendingExpenseRows() {
  return pendingPayloadRows<{
    clientRef: string;
    category: string;
    description: string;
    amount: number;
    createdAt: string;
  }>("pending_expenses");
}

export function pendingCreditAccountRows() {
  return pendingPayloadRows<{
    clientRef: string;
    name: string;
    contactName: string;
    phone: string;
    address: string;
    notes: string;
  }>("pending_credit_accounts");
}

export function pendingCreditInvoiceRows() {
  return pendingPayloadRows<{
    clientRef: string;
    accountRef: string;
    items: { clientRef?: string; slug: string; quantity: number; unitPrice: number }[];
    notes: string;
    createdAt: string;
  }>("pending_credit_invoices");
}

export function pendingCreditPaymentRows() {
  return pendingPayloadRows<{
    clientRef: string;
    accountRef: string;
    amount: number;
    method: string;
    note: string;
    itemRefs?: string[];
    allocations?: { itemRef: string; itemName: string; amount: number }[];
    createdAt: string;
  }>("pending_credit_payments");
}

export function pendingCreditAccountArchiveRows() {
  return pendingPayloadRows<{ accountRef: string; archived: boolean }>(
    "pending_credit_account_archives",
  );
}

export function clearSentCreditAccounts(ids: string[]) {
  clearPendingIds("pending_credit_accounts", ids);
}
export function clearSentCreditInvoices(ids: string[]) {
  clearPendingIds("pending_credit_invoices", ids);
}
export function clearSentCreditPayments(ids: string[]) {
  clearPendingIds("pending_credit_payments", ids);
}
export function clearSentCreditAccountArchives(ids: string[]) {
  clearPendingIds("pending_credit_account_archives", ids);
}

/* ------------------------------------------------------------------ sync I/O --- */

export function hasPendingChanges(): boolean {
  const tables = [
    "products where dirty = 1",
    "pending_deletes",
    "pending_order_status",
    "pending_sales",
    "pending_categories",
    "pending_expenses",
    "pending_credit_accounts",
    "pending_credit_invoices",
    "pending_credit_payments",
    "pending_credit_account_archives",
    "pending_expense_categories",
    "pending_credit_payment_methods",
  ];
  let total = 0;
  for (const source of tables) {
    const row = db.prepare(`select count(*) as n from ${source}`).get() as { n: number };
    total += Number(row.n);
  }
  return total > 0;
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

type ServerExpense = {
  id?: string;
  clientRef?: string | null;
  category: string;
  description: string;
  amount: number;
  worker: string;
  createdAt: string;
};

type ServerCreditAccount = {
  id: string;
  clientRef?: string | null;
  name: string;
  contactName: string;
  phone: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
};

type ServerCreditInvoice = {
  id: string;
  clientRef?: string | null;
  reference: string;
  accountId: string;
  worker: string;
  notes: string;
  subtotal: number;
  createdAt: string;
  items: {
    id?: string;
    clientRef?: string | null;
    productSlug: string;
    name: string;
    quantity: number;
    unitPrice: number;
    paidAmount?: number;
    position?: number;
  }[];
};

type ServerCreditPayment = {
  id: string;
  clientRef?: string | null;
  accountId: string;
  worker: string;
  amount: number;
  method: string;
  note: string;
  createdAt: string;
  allocations?: { itemId?: string; itemRef: string; itemName: string; amount: number }[];
};

export function applySnapshot(
  snapshot: {
    serverTime: string;
    products: ServerProduct[];
    categories: Category[];
    orders?: ServerOrder[];
    expenses?: ServerExpense[];
    expenseCategories?: string[];
    creditPaymentMethods?: string[];
    credit?: {
      accounts: ServerCreditAccount[];
      invoices: ServerCreditInvoice[];
      payments: ServerCreditPayment[];
    };
  },
  sent: {
    productStamps: Record<string, string>;
    deletedSlugs: string[];
    orderStatusStamps: Record<string, string>;
    categorySlugs?: string[];
    expenseIds?: string[];
    creditAccountIds?: string[];
    creditInvoiceIds?: string[];
    creditPaymentIds?: string[];
    creditArchiveIds?: string[];
    expenseCategoryAdds?: string[];
    expenseCategoryRemoves?: string[];
    creditPaymentMethodAdds?: string[];
    creditPaymentMethodRemoves?: string[];
  },
) {
  const now = new Date().toISOString();
  const sentCategorySet = new Set(sent.categorySlugs ?? []);
  const sentExpenseSet = new Set(sent.expenseIds ?? []);
  const sentCreditAccountSet = new Set(sent.creditAccountIds ?? []);
  const sentCreditInvoiceSet = new Set(sent.creditInvoiceIds ?? []);
  const sentCreditPaymentSet = new Set(sent.creditPaymentIds ?? []);
  const sentCreditArchiveSet = new Set(sent.creditArchiveIds ?? []);
  const sentExpenseCategoryAddSet = new Set(sent.expenseCategoryAdds ?? []);
  const sentExpenseCategoryRemoveSet = new Set(sent.expenseCategoryRemoves ?? []);
  const sentCreditMethodAddSet = new Set(sent.creditPaymentMethodAdds ?? []);
  const sentCreditMethodRemoveSet = new Set(sent.creditPaymentMethodRemoves ?? []);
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

    const keepPendingCategories = pendingCategories().filter(
      (category) => !sentCategorySet.has(category.slug),
    );
    db.prepare("delete from categories").run();
    const insertCategory = db.prepare(
      "insert or ignore into categories (slug, name, blurb, position) values (?, ?, ?, ?)",
    );
    for (const c of snapshot.categories ?? []) {
      insertCategory.run(c.slug, c.name, c.blurb ?? "", c.position ?? 0);
    }
    for (const c of keepPendingCategories) {
      insertCategory.run(c.slug, c.name, c.blurb ?? "", c.position ?? 0);
    }
    clearSentCategories([...sentCategorySet]);

    if (Array.isArray(snapshot.expenseCategories) && snapshot.expenseCategories.length > 0) {
      db.prepare("delete from expense_categories").run();
      const insertExpenseCategory = db.prepare(
        "insert or replace into expense_categories (name, position) values (?, ?)",
      );
      snapshot.expenseCategories.forEach((name, index) =>
        insertExpenseCategory.run(name, index + 1),
      );
      const pendingOps = db
        .prepare("select name, action from pending_expense_categories")
        .all() as { name: string; action: string }[];
      for (const op of pendingOps) {
        if (op.action === "add" && !sentExpenseCategoryAddSet.has(op.name)) {
          insertExpenseCategory.run(op.name, 1000);
        } else if (op.action === "remove" && !sentExpenseCategoryRemoveSet.has(op.name)) {
          db.prepare("delete from expense_categories where name = ?").run(op.name);
        }
      }
      clearSentExpenseCategoryOps([...sentExpenseCategoryAddSet], [...sentExpenseCategoryRemoveSet]);
    }

    if (
      Array.isArray(snapshot.creditPaymentMethods) &&
      snapshot.creditPaymentMethods.length > 0
    ) {
      db.prepare("delete from credit_payment_methods").run();
      const insertCreditMethod = db.prepare(
        "insert or replace into credit_payment_methods (name, position) values (?, ?)",
      );
      snapshot.creditPaymentMethods.forEach((name, index) =>
        insertCreditMethod.run(name, index + 1),
      );
      const pendingMethodOps = db
        .prepare("select name, action from pending_credit_payment_methods")
        .all() as { name: string; action: string }[];
      for (const op of pendingMethodOps) {
        if (op.action === "add" && !sentCreditMethodAddSet.has(op.name)) {
          insertCreditMethod.run(op.name, 1000);
        } else if (op.action === "remove" && !sentCreditMethodRemoveSet.has(op.name)) {
          db.prepare("delete from credit_payment_methods where name = ?").run(op.name);
        }
      }
      clearSentCreditPaymentMethodOps(
        [...sentCreditMethodAddSet],
        [...sentCreditMethodRemoveSet],
      );
    }

    // Replace local caches for expenses and credit, then re-apply anything
    // created while the sync was in flight.
    db.prepare("delete from expenses").run();
    const insertExpense = db.prepare(
      `insert or replace into expenses
        (id, client_ref, category, description, amount, worker, created_at, pending)
       values (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const expense of snapshot.expenses ?? []) {
      insertExpense.run(
        expense.id ?? expense.clientRef ?? randomUUID(),
        expense.clientRef ?? null,
        expense.category,
        expense.description ?? "",
        expense.amount,
        expense.worker ?? "",
        expense.createdAt,
        0,
      );
    }
    for (const { clientId, payload } of pendingExpenseRows()) {
      if (sentExpenseSet.has(clientId)) continue;
      insertExpense.run(
        clientId,
        clientId,
        payload.category,
        payload.description ?? "",
        payload.amount,
        "You",
        payload.createdAt,
        1,
      );
    }
    clearSentExpenses([...sentExpenseSet]);

    db.prepare("delete from credit_accounts").run();
    db.prepare("delete from credit_invoices").run();
    db.prepare("delete from credit_invoice_items").run();
    db.prepare("delete from credit_payments").run();
    const insertCreditAccount = db.prepare(
      `insert or replace into credit_accounts
        (id, client_ref, name, contact_name, phone, address, notes, created_at, updated_at, pending, archived, archived_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const account of snapshot.credit?.accounts ?? []) {
      insertCreditAccount.run(
        account.id,
        account.clientRef ?? null,
        account.name,
        account.contactName ?? "",
        account.phone ?? "",
        account.address ?? "",
        account.notes ?? "",
        account.createdAt,
        account.updatedAt ?? account.createdAt,
        0,
        account.archived ? 1 : 0,
        account.archived ? account.updatedAt ?? now : null,
      );
    }
    for (const { clientId, payload } of pendingCreditAccountRows()) {
      if (sentCreditAccountSet.has(clientId)) continue;
      insertCreditAccount.run(
        clientId,
        clientId,
        payload.name,
        payload.contactName ?? "",
        payload.phone ?? "",
        payload.address ?? "",
        payload.notes ?? "",
        new Date().toISOString(),
        new Date().toISOString(),
        1,
        0,
        null,
      );
    }
    clearSentCreditAccounts([...sentCreditAccountSet]);
    for (const { clientId, payload } of pendingCreditAccountArchiveRows()) {
      if (sentCreditArchiveSet.has(clientId)) continue;
      db.prepare(
        "update credit_accounts set archived = ?, archived_at = ? where id = ? or client_ref = ?",
      ).run(payload.archived ? 1 : 0, payload.archived ? now : null, payload.accountRef, payload.accountRef);
    }
    clearSentCreditAccountArchives([...sentCreditArchiveSet]);

    const insertCreditInvoice = db.prepare(
      `insert or replace into credit_invoices
        (id, client_ref, reference, account_id, worker, notes, subtotal, created_at, items, pending)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertCreditItem = db.prepare(
      `insert or replace into credit_invoice_items
        (id, client_ref, invoice_id, account_id, product_slug, name, quantity, unit_price, paid_amount, position)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const invoice of snapshot.credit?.invoices ?? []) {
      insertCreditInvoice.run(
        invoice.id,
        invoice.clientRef ?? null,
        invoice.reference,
        invoice.accountId,
        invoice.worker ?? "",
        invoice.notes ?? "",
        invoice.subtotal,
        invoice.createdAt,
        JSON.stringify(invoice.items ?? []),
        0,
      );
      invoice.items.forEach((item, index) =>
        insertCreditItem.run(
          item.id ?? item.clientRef ?? `${invoice.id}:${index}`,
          item.clientRef ?? null,
          invoice.id,
          invoice.accountId,
          item.productSlug,
          item.name,
          item.quantity,
          item.unitPrice,
          item.paidAmount ?? 0,
          item.position ?? index,
        ),
      );
    }
    for (const { clientId, payload } of pendingCreditInvoiceRows()) {
      if (sentCreditInvoiceSet.has(clientId)) continue;
      const invoiceItems: CreditInvoiceItem[] = payload.items.map((item, index) => {
        const product = getProduct(item.slug);
        const itemClientRef = item.clientRef ?? randomUUID();
        return {
          id: itemClientRef,
          clientRef: itemClientRef,
          productSlug: item.slug,
          name: product?.name ?? item.slug,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          paidAmount: 0,
          position: index,
        };
      });
      insertCreditInvoice.run(
        clientId,
        clientId,
        `CR-PENDING-${clientId.slice(0, 4).toUpperCase()}`,
        payload.accountRef,
        "You",
        payload.notes ?? "",
        invoiceItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
        payload.createdAt,
        JSON.stringify(invoiceItems),
        1,
      );
      for (const item of invoiceItems) {
        insertCreditItem.run(
          item.id!,
          item.clientRef!,
          clientId,
          payload.accountRef,
          item.productSlug,
          item.name,
          item.quantity,
          item.unitPrice,
          item.paidAmount ?? 0,
          item.position ?? 0,
        );
      }
    }
    clearSentCreditInvoices([...sentCreditInvoiceSet]);

    const insertCreditPayment = db.prepare(
      `insert or replace into credit_payments
        (id, client_ref, account_id, worker, amount, method, note, created_at, pending, allocations)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const payment of snapshot.credit?.payments ?? []) {
      insertCreditPayment.run(
        payment.id,
        payment.clientRef ?? null,
        payment.accountId,
        payment.worker ?? "",
        payment.amount,
        payment.method,
        payment.note ?? "",
        payment.createdAt,
        0,
        JSON.stringify(payment.allocations ?? []),
      );
    }
    for (const { clientId, payload } of pendingCreditPaymentRows()) {
      if (sentCreditPaymentSet.has(clientId)) continue;
      insertCreditPayment.run(
        clientId,
        clientId,
        payload.accountRef,
        "You",
        payload.amount,
        payload.method,
        payload.note ?? "",
        payload.createdAt,
        1,
        JSON.stringify(payload.allocations ?? []),
      );
      for (const allocation of payload.allocations ?? []) {
        db.prepare(
          "update credit_invoice_items set paid_amount = paid_amount + ? where client_ref = ? or id = ?",
        ).run(allocation.amount, allocation.itemRef, allocation.itemRef);
      }
    }
    clearSentCreditPayments([...sentCreditPaymentSet]);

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
