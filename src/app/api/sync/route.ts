import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { nextCreditReference, nextOrderReference } from "@/lib/order-ref";
import { syncAuthorised, syncStaff } from "@/lib/sync-auth";
import { getSyncRevision } from "@/lib/sync-revision";
import { parseRupees } from "@/lib/ledger";
import { allocateCreditPayment } from "@/lib/credit-ledger";
import {
  addCreditPaymentMethod,
  getCreditPaymentMethodNames,
  getCreditPaymentMethods,
  pickCreditPaymentMethod,
  removeCreditPaymentMethod,
} from "@/lib/credit-payment-methods";
import {
  addExpenseCategory,
  getExpenseCategories,
  getExpenseCategoryNames,
  removeExpenseCategory,
} from "@/lib/expense-categories";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ORDER_STATUSES = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];
/** Only storefront-facing settings are ever sent to the desktop app. */
const PUBLIC_SETTING_KEYS = new Set([
  "announcement",
  "freeDeliveryThreshold",
  "email",
  "phone",
  "whatsappNumber",
]);
const NO_STORE = { "Cache-Control": "no-store" };

function toIntOrNull(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed =
    typeof value === "number" ? value : Number.parseInt(String(value).replace(/[^\d-]/g, ""), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

function money(value: number | null) {
  return value === null ? "on request" : `₨ ${value.toLocaleString("en-PK")}`;
}

function summariseChanges(
  existing: {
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
    images: { url: string }[];
    categories: { slug: string }[];
  },
  next: {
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
  },
  imageUrls: string[],
  categorySlugs: string[],
) {
  const changes: string[] = [];
  if (existing.name !== next.name) changes.push(`name → “${next.name}”`);
  if (existing.sku !== next.sku) changes.push("SKU");
  if (existing.price !== next.price) changes.push(`price ${money(existing.price)} → ${money(next.price)}`);
  if (existing.costPrice !== next.costPrice) changes.push("cost price");
  if (existing.stock !== next.stock) {
    changes.push(`stock ${existing.stock ?? "not tracked"} → ${next.stock ?? "not tracked"}`);
  }
  if (existing.inStock !== next.inStock) changes.push(next.inStock ? "marked in stock" : "marked OUT OF STOCK");
  if (existing.published !== next.published) changes.push(next.published ? "published" : "hidden (draft)");
  if (existing.featured !== next.featured) changes.push(next.featured ? "featured" : "not featured");
  if (existing.onSale !== next.onSale) changes.push("sale badge");
  if (existing.regularPrice !== next.regularPrice) changes.push("compare-at price");
  if (existing.shortDescription !== next.shortDescription || existing.description !== next.description) {
    changes.push("description");
  }
  const oldImages = existing.images.map((image) => image.url).join("|");
  if (oldImages !== imageUrls.join("|")) changes.push("images");
  const oldCategories = existing.categories.map((category) => category.slug).sort().join(",");
  if (oldCategories !== [...categorySlugs].sort().join(",")) changes.push("collections");
  return changes;
}

type ProductInput = {
  slug?: string;
  name?: string;
  sku?: string | null;
  shortDescription?: string;
  description?: string;
  price?: number | null;
  costPrice?: number | null;
  regularPrice?: number | null;
  stock?: number | null;
  onSale?: boolean;
  inStock?: boolean;
  featured?: boolean;
  published?: boolean;
  primaryCategory?: string | null;
  categories?: string[];
  images?: string[];
};

type OrderUpdate = { id?: string; status?: string; paymentMethod?: string };
type ShopSaleInput = {
  clientId?: string;
  items?: { slug?: string; quantity?: number; unitPrice?: number | null }[];
  paymentMethod?: string;
  customerName?: string;
  phone?: string;
  notes?: string;
};
type CategoryInput = { slug?: string; name?: string; blurb?: string };
type ExpenseInput = {
  clientRef?: string;
  category?: string;
  description?: string;
  amount?: number | string;
  createdAt?: string;
};
type CreditAccountInput = {
  clientRef?: string;
  name?: string;
  contactName?: string;
  phone?: string;
  address?: string;
  notes?: string;
};
type CreditInvoiceInput = {
  clientRef?: string;
  accountRef?: string;
  accountId?: string;
  notes?: string;
  createdAt?: string;
  items?: {
    clientRef?: string;
    slug?: string;
    quantity?: number;
    unitPrice?: number | string | null;
  }[];
};
type CreditPaymentInput = {
  clientRef?: string;
  accountRef?: string;
  accountId?: string;
  amount?: number | string;
  method?: string;
  note?: string;
  itemRefs?: string[];
  createdAt?: string;
};
type CreditArchiveInput = { accountRef?: string; accountId?: string; archived?: boolean };
type ExpenseCategoryInput = string | { name?: string };

type SaleResult = { clientId: string; ok: boolean; orderId?: string; reference?: string; error?: string };
type ExpenseResult = { clientRef: string; ok: boolean; id?: string; error?: string };
type CreditResult = { clientRef: string; ok: boolean; id?: string; reference?: string; error?: string };
type CreditResults = { accounts: CreditResult[]; invoices: CreditResult[]; payments: CreditResult[] };

const SHOP_PAYMENT_METHODS = ["Cash", "Card", "Online transfer"];

/** ECD-PT-001 style fallback SKU for products saved without one. */
async function autoSku(name: string) {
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
  for (let n = 1; n <= 999; n += 1) {
    const candidate = `ECD-${prefix}-${String(n).padStart(3, "0")}`;
    const clash = await prisma.product.findFirst({
      where: { sku: { equals: candidate, mode: "insensitive" } },
      select: { id: true },
    });
    if (!clash) return candidate;
  }
  return `ECD-${prefix}-${String(Date.now()).slice(-4)}`;
}

function localDateOrNow(value: unknown) {
  if (typeof value === "string" && value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() < Date.now() + 60_000) return parsed;
  }
  return new Date();
}

const productInclude = {
  images: { orderBy: { position: "asc" as const } },
  categories: { select: { slug: true, name: true } },
};

async function snapshot(
  since: Date,
  capturedAt: Date,
  includeOrderIds: string[] = [],
  includeCost = false,
) {
  const [
    products,
    categories,
    orders,
    settings,
    expenses,
    creditAccounts,
    creditInvoices,
    creditPayments,
    expenseCategories,
    creditPaymentMethods,
  ] = await Promise.all([
    prisma.product.findMany({ orderBy: { name: "asc" }, include: productInclude }),
    prisma.category.findMany({ orderBy: { position: "asc" } }),
    prisma.order.findMany({
      where:
        includeOrderIds.length > 0
          ? { OR: [{ updatedAt: { gt: since } }, { id: { in: includeOrderIds } }] }
          : { updatedAt: { gt: since } },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    }),
    prisma.setting.findMany(),
    prisma.expense.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.creditAccount.findMany({ orderBy: { name: "asc" } }),
    prisma.creditInvoice.findMany({
      orderBy: { createdAt: "desc" },
      include: { items: { orderBy: [{ position: "asc" }, { id: "asc" }] } },
    }),
    prisma.creditPayment.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        allocations: {
          include: { item: { select: { id: true, clientRef: true, name: true } } },
        },
      },
    }),
    getExpenseCategories(),
    getCreditPaymentMethods(),
  ]);

  return {
    serverTime: capturedAt.toISOString(),
    products: products.map((product) => ({
      slug: product.slug,
      name: product.name,
      sku: product.sku,
      shortDescription: product.shortDescription,
      description: product.description,
      price: product.price,
      // Cost prices stay on the owner's devices only; staff snapshots never include them.
      costPrice: includeCost ? product.costPrice : null,
      regularPrice: product.regularPrice,
      stock: product.stock,
      onSale: product.onSale,
      inStock: product.inStock,
      featured: product.featured,
      published: product.published,
      primaryCategory: product.primaryCategory,
      categories: product.categories.map((category) => category.slug),
      images: product.images.map((image) => image.url),
      updatedAt: product.updatedAt.toISOString(),
    })),
    categories: categories.map((category) => ({
      slug: category.slug,
      name: category.name,
      blurb: category.blurb,
      position: category.position,
    })),
    expenses: expenses.map((expense) => ({
      id: expense.id,
      clientRef: expense.clientRef,
      category: expense.category,
      description: expense.description,
      amount: expense.amount,
      worker: expense.worker,
      createdAt: expense.createdAt.toISOString(),
    })),
    expenseCategories: expenseCategories.map((category) => category.name),
    creditPaymentMethods: creditPaymentMethods.map((method) => method.name),
    credit: {
      accounts: creditAccounts.map((account) => ({
        id: account.id,
        clientRef: account.clientRef,
        name: account.name,
        contactName: account.contactName,
        phone: account.phone,
        address: account.address,
        notes: account.notes,
        archived: account.archived,
        createdAt: account.createdAt.toISOString(),
        updatedAt: account.updatedAt.toISOString(),
      })),
      invoices: creditInvoices.map((invoice) => ({
        id: invoice.id,
        clientRef: invoice.clientRef,
        reference: invoice.reference,
        accountId: invoice.accountId,
        worker: invoice.worker,
        notes: invoice.notes,
        subtotal: invoice.subtotal,
        createdAt: invoice.createdAt.toISOString(),
        items: invoice.items.map((item) => ({
          id: item.id,
          clientRef: item.clientRef,
          productSlug: item.productSlug,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          position: item.position,
          paidAmount: item.paidAmount,
        })),
      })),
      payments: creditPayments.map((payment) => ({
        id: payment.id,
        clientRef: payment.clientRef,
        accountId: payment.accountId,
        worker: payment.worker,
        amount: payment.amount,
        method: payment.method,
        note: payment.note,
        createdAt: payment.createdAt.toISOString(),
        allocations: payment.allocations.map((allocation) => ({
          itemId: allocation.item.id,
          itemRef: allocation.item.clientRef ?? allocation.item.id,
          itemName: allocation.item.name,
          amount: allocation.amount,
        })),
      })),
    },
    orders: orders.map((order) => ({
      id: order.id,
      reference: order.reference,
      channel: order.channel,
      clientRef: order.clientRef,
      status: order.status,
      customerName: order.customerName,
      phone: order.phone,
      city: order.city,
      address: order.address,
      notes: order.notes,
      paymentMethod: order.paymentMethod,
      subtotal: order.subtotal,
      quoteCount: order.quoteCount,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      items: order.items.map((item) => ({
        id: item.id,
        productSlug: item.productSlug,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    })),
    settings: Object.fromEntries(
      settings
        .filter((row) => PUBLIC_SETTING_KEYS.has(row.key))
        .map((row) => [row.key, row.value]),
    ),
  };
}

/** Connectivity check for the desktop app's "Test connection" button. */
export async function GET(request: Request) {
  if (!syncAuthorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401, headers: NO_STORE });
  }
  const staff = await syncStaff(request);
  if (!staff) {
    return NextResponse.json(
      { error: "Staff sign-in required." },
      { status: 401, headers: NO_STORE },
    );
  }
  const [products, orders, categories] = await Promise.all([
    prisma.product.count(),
    prisma.order.count(),
    prisma.category.count(),
  ]);
  return NextResponse.json(
    {
      ok: true,
      serverTime: new Date().toISOString(),
      counts: { products, orders, categories },
    },
    { headers: NO_STORE },
  );
}

/**
 * Push local changes (products, deletions, order updates) and pull everything
 * changed since `since`. The desktop app is the only writer of products.
 */
export async function POST(request: Request) {
  if (!syncAuthorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401, headers: NO_STORE });
  }
  const staff = await syncStaff(request);
  if (!staff) {
    return NextResponse.json(
      { error: "Staff sign-in required." },
      { status: 401, headers: NO_STORE },
    );
  }

  let body: {
    since?: string;
    products?: ProductInput[];
    newCategories?: CategoryInput[];
    deletedSlugs?: string[];
    orderStatuses?: { id: string; status: string }[];
    orderUpdates?: OrderUpdate[];
    shopSales?: ShopSaleInput[];
    expenses?: ExpenseInput[];
    creditAccounts?: CreditAccountInput[];
    creditInvoices?: CreditInvoiceInput[];
    creditPayments?: CreditPaymentInput[];
    creditAccountArchives?: CreditArchiveInput[];
    newExpenseCategories?: ExpenseCategoryInput[];
    removedExpenseCategories?: string[];
    newCreditPaymentMethods?: ExpenseCategoryInput[];
    removedCreditPaymentMethods?: string[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Identity always comes from the verified session, never from the payload.
  const worker = staff.name.slice(0, 60);
  const staffId = staff.isOwner ? null : staff.id;
  const products = (Array.isArray(body.products) ? body.products : []).slice(0, 500);
  const newCategories: CategoryInput[] = (Array.isArray(body.newCategories) ? body.newCategories : []).slice(0, 100);
  const deletedSlugs = (Array.isArray(body.deletedSlugs) ? body.deletedSlugs : []).slice(0, 500);
  const updates: OrderUpdate[] = [
    ...(Array.isArray(body.orderUpdates) ? body.orderUpdates : []),
    ...(Array.isArray(body.orderStatuses) ? body.orderStatuses : []),
  ].slice(0, 500);

  const shopSales: ShopSaleInput[] = (Array.isArray(body.shopSales) ? body.shopSales : []).slice(
    0,
    200,
  );
  const expenseInputs: ExpenseInput[] = (Array.isArray(body.expenses) ? body.expenses : []).slice(0, 200);
  const creditAccountInputs: CreditAccountInput[] = (Array.isArray(body.creditAccounts)
    ? body.creditAccounts
    : []
  ).slice(0, 200);
  const creditInvoiceInputs: CreditInvoiceInput[] = (Array.isArray(body.creditInvoices)
    ? body.creditInvoices
    : []
  ).slice(0, 200);
  const creditPaymentInputs: CreditPaymentInput[] = (Array.isArray(body.creditPayments)
    ? body.creditPayments
    : []
  ).slice(0, 300);
  const creditArchiveInputs: CreditArchiveInput[] = (Array.isArray(body.creditAccountArchives)
    ? body.creditAccountArchives
    : []
  ).slice(0, 100);
  const newExpenseCategories: ExpenseCategoryInput[] = (Array.isArray(body.newExpenseCategories)
    ? body.newExpenseCategories
    : []
  ).slice(0, 50);
  const removedExpenseCategories: string[] = (Array.isArray(body.removedExpenseCategories)
    ? body.removedExpenseCategories
    : []
  )
    .map((name) => String(name).trim())
    .filter(Boolean)
    .slice(0, 50);
  const newCreditPaymentMethods: ExpenseCategoryInput[] = (
    Array.isArray(body.newCreditPaymentMethods) ? body.newCreditPaymentMethods : []
  ).slice(0, 50);
  const removedCreditPaymentMethods: string[] = (Array.isArray(body.removedCreditPaymentMethods)
    ? body.removedCreditPaymentMethods
    : []
  )
    .map((name) => String(name).trim())
    .filter(Boolean)
    .slice(0, 50);
  const saleResults: SaleResult[] = [];
  const expenseResults: ExpenseResult[] = [];
  const creditResults: CreditResults = { accounts: [], invoices: [], payments: [] };

  // ---- new collections (categories) created on the desktop ----
  if (newCategories.length > 0) {
    const maxPosition =
      (
        await prisma.category.aggregate({ _max: { position: true } })
      )._max.position ?? 0;
    let nextPosition = maxPosition + 1;
    for (const input of newCategories) {
      const name = String(input?.name ?? "").trim().slice(0, 60);
      if (!name) continue;
      const slug = slugify(String(input?.slug ?? "") || name);
      if (!slug) continue;
      const existing = await prisma.category.findUnique({ where: { slug } });
      if (existing) continue;
      const created = await prisma.category.create({
        data: {
          slug,
          name,
          blurb: String(input?.blurb ?? "").trim().slice(0, 240),
          position: nextPosition,
        },
      });
      nextPosition += 1;
      await prisma.activityLog
        .create({
          data: {
            worker,
            staffId,
            action: "category.created",
            entity: "category",
            entityId: created.slug,
            summary: `Added collection “${name}”`,
          },
        })
        .catch(() => null);
    }
  }

  // ---- expense category add/remove (desktop manages its own list) ----
  for (const input of newExpenseCategories) {
    const name = typeof input === "string" ? input : String(input?.name ?? "");
    await addExpenseCategory(name).catch(() => null);
  }
  const activeExpenseCategories = new Set(await getExpenseCategoryNames());

  // ---- expenses ----
  for (const input of expenseInputs) {
    const clientRef = String(input?.clientRef ?? "").trim().slice(0, 80);
    if (!clientRef) continue;
    try {
      const existing = await prisma.expense.findUnique({ where: { clientRef }, select: { id: true } });
      if (existing) {
        expenseResults.push({ clientRef, ok: true, id: existing.id });
        continue;
      }
      const category = String(input.category ?? "").trim();
      if (!activeExpenseCategories.has(category)) {
        expenseResults.push({ clientRef, ok: false, error: "Pick a valid expense category." });
        continue;
      }
      const amount = parseRupees(input.amount);
      if (!amount) {
        expenseResults.push({ clientRef, ok: false, error: "Enter an amount above zero." });
        continue;
      }
      const description = String(input.description ?? "").trim().slice(0, 300);
      const created = await prisma.expense.create({
        data: {
          clientRef,
          category,
          description,
          amount,
          worker,
          staffId,
          createdAt: localDateOrNow(input.createdAt),
        },
        select: { id: true },
      });
      await prisma.activityLog
        .create({
          data: {
            worker,
            staffId,
            action: "expense.created",
            entity: "expense",
            entityId: created.id,
            summary: `Expense · ${category} · PKR ${amount.toLocaleString("en-PK")}${
              description ? ` · ${description}` : ""
            }`.slice(0, 300),
          },
        })
        .catch(() => null);
      expenseResults.push({ clientRef, ok: true, id: created.id });
    } catch {
      expenseResults.push({ clientRef, ok: false, error: "Could not save this expense." });
    }
  }

  // Remove categories only after pending expenses for them were processed.
  for (const name of removedExpenseCategories) {
    await removeExpenseCategory(name).catch(() => null);
  }

  // ---- credit payment methods add/remove (desktop manages its own list) ----
  for (const input of newCreditPaymentMethods) {
    const name = typeof input === "string" ? input : String(input?.name ?? "");
    await addCreditPaymentMethod(name).catch(() => null);
  }
  const activeCreditPaymentMethods = await getCreditPaymentMethodNames();

  // ---- credit accounts (business / school / person) ----
  for (const input of creditAccountInputs) {
    const clientRef = String(input?.clientRef ?? "").trim().slice(0, 80);
    if (!clientRef) continue;
    try {
      const existing = await prisma.creditAccount.findUnique({
        where: { clientRef },
        select: { id: true },
      });
      if (existing) {
        creditResults.accounts.push({ clientRef, ok: true, id: existing.id });
        continue;
      }
      const name = String(input?.name ?? "").trim().slice(0, 120);
      if (!name) {
        creditResults.accounts.push({ clientRef, ok: false, error: "Enter the account name." });
        continue;
      }
      const created = await prisma.creditAccount.create({
        data: {
          clientRef,
          name,
          contactName: String(input?.contactName ?? "").trim().slice(0, 100),
          phone: String(input?.phone ?? "").trim().slice(0, 40),
          address: String(input?.address ?? "").trim().slice(0, 300),
          notes: String(input?.notes ?? "").trim().slice(0, 1000),
        },
        select: { id: true },
      });
      await prisma.activityLog
        .create({
          data: {
            worker,
            staffId,
            action: "credit.account.created",
            entity: "creditAccount",
            entityId: created.id,
            summary: `Added credit account “${name}”`,
          },
        })
        .catch(() => null);
      creditResults.accounts.push({ clientRef, ok: true, id: created.id });
    } catch {
      creditResults.accounts.push({ clientRef, ok: false, error: "Could not add this account." });
    }
  }

  // ---- archive / restore credit accounts (ended contracts keep their history) ----
  for (const input of creditArchiveInputs) {
    const accountRef = String(input?.accountRef ?? input?.accountId ?? "").trim();
    if (!accountRef) continue;
    const account = await prisma.creditAccount.findFirst({
      where: { OR: [{ id: accountRef }, { clientRef: accountRef }] },
      select: { id: true, name: true, archived: true },
    });
    if (!account) continue;
    const archived = input?.archived !== false;
    if (account.archived === archived) continue;
    await prisma.creditAccount.update({
      where: { id: account.id },
      data: { archived, archivedAt: archived ? new Date() : null },
    });
    await prisma.activityLog
      .create({
        data: {
          worker,
          staffId,
          action: archived ? "credit.account.archived" : "credit.account.restored",
          entity: "creditAccount",
          entityId: account.id,
          summary: `${archived ? "Removed credit account" : "Restored credit account"} “${account.name}”`,
        },
      })
      .catch(() => null);
  }

  // ---- credit invoices: goods handed over now, payment later ----
  for (const input of creditInvoiceInputs) {
    const clientRef = String(input?.clientRef ?? "").trim().slice(0, 80);
    if (!clientRef) continue;
    try {
      const existing = await prisma.creditInvoice.findUnique({
        where: { clientRef },
        select: { id: true, reference: true },
      });
      if (existing) {
        creditResults.invoices.push({
          clientRef,
          ok: true,
          id: existing.id,
          reference: existing.reference,
        });
        continue;
      }

      const accountRef = String(input?.accountRef ?? input?.accountId ?? "").trim();
      const account = accountRef
        ? await prisma.creditAccount.findFirst({
            where: { OR: [{ id: accountRef }, { clientRef: accountRef }] },
            select: { id: true, name: true },
          })
        : null;
      if (!account) {
        creditResults.invoices.push({
          clientRef,
          ok: false,
          error: "Credit account not found.",
        });
        continue;
      }

      const invoiceItems = (Array.isArray(input?.items) ? input.items : [])
        .slice(0, 50)
        .map((item) => ({
          clientRef: item?.clientRef ? String(item.clientRef).trim().slice(0, 80) : null,
          slug: String(item?.slug ?? ""),
          quantity: Math.max(1, Math.min(99, Number.parseInt(String(item?.quantity ?? 1), 10) || 1)),
          unitPrice:
            item?.unitPrice === null || item?.unitPrice === undefined || item?.unitPrice === ""
              ? null
              : Math.max(0, Math.round(Number(item.unitPrice))),
        }))
        .filter((item) => item.slug);
      if (invoiceItems.length === 0) {
        creditResults.invoices.push({ clientRef, ok: false, error: "Add at least one product." });
        continue;
      }

      const invoiceProducts = await prisma.product.findMany({
        where: { slug: { in: [...new Set(invoiceItems.map((item) => item.slug))] } },
        select: { id: true, slug: true, name: true, price: true, stock: true, inStock: true },
      });
      const bySlug = new Map(invoiceProducts.map((product) => [product.slug, product]));
      const unavailable = invoiceItems.find((item) => {
        const product = bySlug.get(item.slug);
        if (!product || !product.inStock) return true;
        return product.stock !== null && product.stock < item.quantity;
      });
      if (unavailable) {
        const product = bySlug.get(unavailable.slug);
        creditResults.invoices.push({
          clientRef,
          ok: false,
          error: product
            ? `${product.name} doesn't have enough stock.`
            : "A product in this invoice no longer exists.",
        });
        continue;
      }

      const lines = invoiceItems.map((item, position) => {
        const product = bySlug.get(item.slug)!;
        return {
          clientRef: item.clientRef,
          productId: product.id,
          productSlug: product.slug,
          name: product.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice ?? product.price ?? 0,
          position,
        };
      });
      const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
      const reference = await nextCreditReference();
      const created = await prisma.creditInvoice.create({
        data: {
          clientRef,
          reference,
          accountId: account.id,
          worker,
          staffId,
          notes: String(input?.notes ?? "").trim().slice(0, 1000),
          subtotal,
          createdAt: localDateOrNow(input?.createdAt),
          items: { create: lines },
        },
        select: { id: true, reference: true },
      });

      for (const line of lines) {
        const product = bySlug.get(line.productSlug);
        if (!product || product.stock === null) continue;
        const next = Math.max(0, product.stock - line.quantity);
        await prisma.product.update({
          where: { id: product.id },
          data: { stock: next, inStock: next > 0 },
        });
      }

      const itemsSummary = lines
        .map((line) => `${line.quantity} × ${line.name}`)
        .join(", ")
        .slice(0, 160);
      await prisma.activityLog
        .create({
          data: {
            worker,
            staffId,
            action: "credit.invoice.created",
            entity: "creditInvoice",
            entityId: created.id,
            summary: `Credit invoice ${created.reference} · ${account.name} · ${itemsSummary} · PKR ${subtotal.toLocaleString("en-PK")}`.slice(0, 300),
          },
        })
        .catch(() => null);
      creditResults.invoices.push({
        clientRef,
        ok: true,
        id: created.id,
        reference: created.reference,
      });
    } catch {
      creditResults.invoices.push({
        clientRef,
        ok: false,
        error: "Could not save this credit invoice.",
      });
    }
  }

  // ---- credit payments received ----
  for (const input of creditPaymentInputs) {
    const clientRef = String(input?.clientRef ?? "").trim().slice(0, 80);
    if (!clientRef) continue;
    try {
      const existing = await prisma.creditPayment.findUnique({
        where: { clientRef },
        select: { id: true },
      });
      if (existing) {
        creditResults.payments.push({ clientRef, ok: true, id: existing.id });
        continue;
      }
      const accountRef = String(input?.accountRef ?? input?.accountId ?? "").trim();
      const account = accountRef
        ? await prisma.creditAccount.findFirst({
            where: { OR: [{ id: accountRef }, { clientRef: accountRef }] },
            select: { id: true, name: true },
          })
        : null;
      if (!account) {
        creditResults.payments.push({ clientRef, ok: false, error: "Credit account not found." });
        continue;
      }
      const amount = parseRupees(input.amount);
      if (!amount) {
        creditResults.payments.push({ clientRef, ok: false, error: "Enter an amount above zero." });
        continue;
      }
      const method = pickCreditPaymentMethod(activeCreditPaymentMethods, input.method);
      const note = String(input.note ?? "").trim().slice(0, 300);
      const itemRefs = (Array.isArray(input.itemRefs) ? input.itemRefs : [])
        .map((ref) => String(ref).trim())
        .filter(Boolean)
        .slice(0, 200);
      const created = await allocateCreditPayment({
        accountId: account.id,
        amount,
        method,
        note,
        worker,
        staffId,
        clientRef,
        itemRefs,
      });
      if (!created.ok) {
        creditResults.payments.push({ clientRef, ok: false, error: created.error });
        continue;
      }
      const paidNames = [...new Set(created.allocations.map((allocation) => allocation.itemName))].join(", ");
      await prisma.activityLog
        .create({
          data: {
            worker,
            staffId,
            action: "credit.payment.received",
            entity: "creditPayment",
            entityId: created.paymentId,
            summary: `Payment received · ${account.name} · PKR ${amount.toLocaleString("en-PK")} · ${method}${
              paidNames ? ` · for ${paidNames}` : created.unallocated > 0 ? " · advance" : ""
            }`.slice(0, 300),
          },
        })
        .catch(() => null);
      creditResults.payments.push({ clientRef, ok: true, id: created.paymentId });
    } catch {
      creditResults.payments.push({ clientRef, ok: false, error: "Could not save this payment." });
    }
  }

  // Remove payment methods only after pending credit payments were processed.
  for (const name of removedCreditPaymentMethods) {
    await removeCreditPaymentMethod(name).catch(() => null);
  }

  // ---- apply shop (onsite) sales from the desktop app ----
  // Processed before product upserts so stock edits and sales don't double-count.
  for (const sale of shopSales) {
    const clientId = String(sale?.clientId ?? "").trim().slice(0, 80);
    if (!clientId) continue;
    try {
      const existingOrder = await prisma.order.findUnique({
        where: { clientRef: clientId },
        select: { id: true, reference: true },
      });
      if (existingOrder) {
        saleResults.push({ clientId, ok: true, orderId: existingOrder.id, reference: existingOrder.reference });
        continue;
      }

      const saleItems = (Array.isArray(sale.items) ? sale.items : [])
        .slice(0, 50)
        .map((item) => ({
          slug: String(item?.slug ?? ""),
          quantity: Math.max(1, Math.min(99, Number.parseInt(String(item?.quantity ?? 1), 10) || 1)),
          unitPrice:
            item?.unitPrice === null || item?.unitPrice === undefined
              ? null
              : Math.max(0, Math.round(Number(item.unitPrice))),
        }))
        .filter((item) => item.slug);
      if (saleItems.length === 0) {
        saleResults.push({ clientId, ok: false, error: "No items in this sale." });
        continue;
      }

      const saleProducts = await prisma.product.findMany({
        where: { slug: { in: [...new Set(saleItems.map((item) => item.slug))] } },
        select: { id: true, slug: true, name: true, price: true, stock: true, inStock: true },
      });
      const bySlug = new Map(saleProducts.map((product) => [product.slug, product]));
      const unavailable = saleItems.find((item) => {
        const product = bySlug.get(item.slug);
        if (!product || !product.inStock) return true;
        return product.stock !== null && product.stock < item.quantity;
      });
      if (unavailable) {
        const product = bySlug.get(unavailable.slug);
        saleResults.push({
          clientId,
          ok: false,
          error: product ? `${product.name} doesn't have enough stock.` : "A product in this sale no longer exists.",
        });
        continue;
      }

      const lines = saleItems.map((item) => {
        const product = bySlug.get(item.slug)!;
        return {
          productId: product.id,
          productSlug: product.slug,
          name: product.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice ?? product.price ?? 0,
        };
      });
      const subtotal = lines.reduce((sum, line) => sum + (line.unitPrice ?? 0) * line.quantity, 0);
      const paymentMethod = SHOP_PAYMENT_METHODS.includes(String(sale.paymentMethod ?? ""))
        ? String(sale.paymentMethod)
        : "Cash";
      const reference = await nextOrderReference();
      const created = await prisma.order.create({
        data: {
          reference,
          channel: "shop",
          clientRef: clientId,
          staffId,
          status: "delivered",
          customerName: String(sale.customerName ?? "").trim().slice(0, 120) || "Walk-in customer",
          phone: String(sale.phone ?? "").trim().slice(0, 40) || "—",
          city: "Gilgit",
          address: "Shop counter (onsite sale)",
          notes: sale.notes ? String(sale.notes).slice(0, 1000) : null,
          paymentMethod,
          subtotal,
          quoteCount: 0,
          items: { create: lines },
        },
        select: { id: true, reference: true, subtotal: true },
      });

      for (const line of lines) {
        const product = bySlug.get(line.productSlug);
        if (!product || product.stock === null) continue;
        const next = Math.max(0, product.stock - line.quantity);
        await prisma.product.update({
          where: { id: product.id },
          data: { stock: next, inStock: next > 0 },
        });
      }

      const itemsSummary = lines
        .map((line) => `${line.quantity} × ${line.name}`)
        .join(", ")
        .slice(0, 180);
      await prisma.activityLog
        .create({
          data: {
            worker,
            staffId,
            action: "order.created",
            entity: "order",
            entityId: created.id,
            summary: `Shop sale ${created.reference} · ${itemsSummary} · ₨ ${created.subtotal.toLocaleString("en-PK")} · ${paymentMethod}`,
          },
        })
        .catch(() => null);

      saleResults.push({ clientId, ok: true, orderId: created.id, reference: created.reference });
    } catch {
      saleResults.push({ clientId, ok: false, error: "Could not record this sale." });
    }
  }

  // ---- apply product upserts ----
  {
  const maxCategoryPosition =
    (await prisma.category.aggregate({ _max: { position: true } }))._max.position ?? 0;
  let nextCategoryPosition = maxCategoryPosition + 1;
  for (const input of products) {
    const name = String(input.name ?? "").trim();
    if (!name) continue;
    const slug = slugify(String(input.slug ?? "") || name);
    if (!slug) continue;

    const categorySlugs = [...new Set((input.categories ?? []).map(String).filter(Boolean))];
    const categoryIds: { id: string }[] = [];
    for (const categorySlug of categorySlugs) {
      const existingCategory = await prisma.category.findUnique({ where: { slug: categorySlug } });
      if (existingCategory) {
        categoryIds.push({ id: existingCategory.id });
      } else {
        const created = await prisma.category.create({
          data: {
            slug: categorySlug,
            name: categorySlug
              .split("-")
              .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
              .join(" "),
            position: nextCategoryPosition,
          },
        });
        nextCategoryPosition += 1;
        categoryIds.push({ id: created.id });
      }
    }

    const existing = await prisma.product.findUnique({
      where: { slug },
      include: { images: { orderBy: { position: "asc" } }, categories: { select: { slug: true } } },
    });

    // Staff devices never receive or control cost prices; preserve the stored value.
    const skuInput = String(input.sku ?? "").trim().slice(0, 60);
    const sku = skuInput || existing?.sku || (await autoSku(name));
    const data = {
      name,
      sku,
      shortDescription: String(input.shortDescription ?? ""),
      description: String(input.description ?? ""),
      price: toIntOrNull(input.price),
      costPrice: staff.isOwner ? toIntOrNull(input.costPrice) : existing?.costPrice ?? null,
      regularPrice: toIntOrNull(input.regularPrice),
      stock: toIntOrNull(input.stock),
      onSale: Boolean(input.onSale),
      inStock: input.inStock !== false,
      featured: Boolean(input.featured),
      published: input.published !== false,
      primaryCategory: input.primaryCategory
        ? String(input.primaryCategory)
        : categorySlugs[0] ?? null,
    };

    const imageUrls = (input.images ?? []).map(String).filter(Boolean);
    const images = imageUrls.map((url, index) => ({ url, alt: name, position: index }));

    await prisma.product.upsert({
      where: { slug },
      update: {
        ...data,
        images: { deleteMany: {}, create: images },
        categories: { set: categoryIds },
      },
      create: {
        ...data,
        slug,
        images: { create: images },
        categories: { connect: categoryIds },
      },
    });

    if (!existing) {
      await prisma.activityLog.create({
        data: {
          worker,
          staffId,
          action: "product.created",
          entity: "product",
          entityId: slug,
          summary: `Added “${name}” · ${money(data.price)}${data.stock === null ? "" : ` · ${data.stock} in stock`}`,
        },
      });
    } else {
      const changes = summariseChanges(existing, data, imageUrls, categorySlugs);
      if (changes.length > 0) {
        await prisma.activityLog.create({
          data: {
            worker,
            staffId,
            action: "product.updated",
            entity: "product",
            entityId: slug,
            summary: `Updated “${name}” — ${changes.join(", ")}`.slice(0, 300),
          },
        });
      }
    }
  }
  }

  // ---- apply deletions ----
  for (const rawSlug of deletedSlugs) {
    const slug = String(rawSlug);
    const existing = await prisma.product.findUnique({ where: { slug }, select: { name: true } });
    if (!existing) continue;
    await prisma.product.delete({ where: { slug } }).catch(() => null);
    await prisma.activityLog.create({
      data: {
        worker,
        staffId,
        action: "product.deleted",
        entity: "product",
        entityId: slug,
        summary: `Deleted product “${existing.name}”`,
      },
    });
  }

  // ---- apply order status / payment updates ----
  const seen = new Set<string>();
  for (const update of updates) {
    const id = update?.id ? String(update.id) : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const existing = await prisma.order.findUnique({ where: { id } });
    if (!existing) continue;

    const data: { status?: string; paymentMethod?: string } = {};
    const notes: string[] = [];

    if (update.status && ORDER_STATUSES.includes(update.status) && update.status !== existing.status) {
      data.status = update.status;
      notes.push(`status ${existing.status} → ${update.status}`);
    }
    // Payment methods can only be changed by the owner (dashboard), never by the desktop app.

    if (Object.keys(data).length > 0) {
      await prisma.order.update({ where: { id }, data });
      await prisma.activityLog.create({
        data: {
          worker,
          staffId,
          action: "order.updated",
          entity: "order",
          entityId: id,
          summary: `Order ${existing.reference}: ${notes.join(", ")}`,
        },
      });
    }
  }

  if (
    products.length > 0 ||
    newCategories.length > 0 ||
    deletedSlugs.length > 0 ||
    updates.length > 0 ||
    shopSales.length > 0 ||
    expenseInputs.length > 0 ||
    creditAccountInputs.length > 0 ||
    creditInvoiceInputs.length > 0 ||
    creditPaymentInputs.length > 0 ||
    creditArchiveInputs.length > 0 ||
    newExpenseCategories.length > 0 ||
    removedExpenseCategories.length > 0 ||
    newCreditPaymentMethods.length > 0 ||
    removedCreditPaymentMethods.length > 0
  ) {
    revalidatePath("/", "layout");
  }

  const sinceDate = body.since ? new Date(body.since) : new Date(0);
  const validSince = Number.isNaN(sinceDate.getTime()) ? new Date(0) : sinceDate;

  // Capture the cursor first, then read the revision, then query the snapshot.
  // The desktop stores both; any write that lands after the revision read bumps
  // the revision and is picked up by the next watcher sync, while `since` stays
  // safely behind it so the order/product query can never skip the change.
  const capturedAt = new Date();
  const revision = await getSyncRevision();
  const createdOrderIds = saleResults
    .map((result) => result.orderId)
    .filter((id): id is string => Boolean(id));
  const data = await snapshot(validSince, capturedAt, createdOrderIds, staff.isOwner);
  return NextResponse.json(
    { ...data, revision, saleResults, expenseResults, creditResults },
    { headers: NO_STORE },
  );
}
