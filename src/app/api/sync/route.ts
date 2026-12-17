import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { nextOrderReference } from "@/lib/order-ref";
import { syncAuthorised, syncStaff } from "@/lib/sync-auth";
import { getSyncRevision } from "@/lib/sync-revision";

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

type SaleResult = { clientId: string; ok: boolean; orderId?: string; reference?: string; error?: string };

const SHOP_PAYMENT_METHODS = ["Cash", "Card", "Online transfer"];

const productInclude = {
  images: { orderBy: { position: "asc" as const } },
  categories: { select: { slug: true, name: true } },
};

async function snapshot(since: Date, capturedAt: Date, includeOrderIds: string[] = []) {
  const [products, categories, orders, settings] = await Promise.all([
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
      costPrice: product.costPrice,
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
    deletedSlugs?: string[];
    orderStatuses?: { id: string; status: string }[];
    orderUpdates?: OrderUpdate[];
    shopSales?: ShopSaleInput[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Identity always comes from the verified staff session, never from the payload.
  const worker = staff.name.slice(0, 60);
  const staffId = staff.id;
  const products = (Array.isArray(body.products) ? body.products : []).slice(0, 500);
  const deletedSlugs = (Array.isArray(body.deletedSlugs) ? body.deletedSlugs : []).slice(0, 500);
  const updates: OrderUpdate[] = [
    ...(Array.isArray(body.orderUpdates) ? body.orderUpdates : []),
    ...(Array.isArray(body.orderStatuses) ? body.orderStatuses : []),
  ].slice(0, 500);

  const shopSales: ShopSaleInput[] = (Array.isArray(body.shopSales) ? body.shopSales : []).slice(
    0,
    200,
  );
  const saleResults: SaleResult[] = [];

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
  for (const input of products) {
    const name = String(input.name ?? "").trim();
    if (!name) continue;
    const slug = slugify(String(input.slug ?? "") || name);
    if (!slug) continue;

    const categorySlugs = [...new Set((input.categories ?? []).map(String).filter(Boolean))];
    const categoryIds: { id: string }[] = [];
    for (const categorySlug of categorySlugs) {
      const existing = await prisma.category.findUnique({ where: { slug: categorySlug } });
      if (existing) {
        categoryIds.push({ id: existing.id });
      } else {
        const created = await prisma.category.create({
          data: {
            slug: categorySlug,
            name: categorySlug
              .split("-")
              .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
              .join(" "),
            position: 99,
          },
        });
        categoryIds.push({ id: created.id });
      }
    }

    const data = {
      name,
      sku: input.sku ? String(input.sku).trim() : null,
      shortDescription: String(input.shortDescription ?? ""),
      description: String(input.description ?? ""),
      price: toIntOrNull(input.price),
      costPrice: toIntOrNull(input.costPrice),
      regularPrice: toIntOrNull(input.regularPrice),
      stock: toIntOrNull(input.stock),
      onSale: Boolean(input.onSale),
      inStock: input.inStock !== false,
      featured: Boolean(input.featured),
      published: input.published !== false,
      primaryCategory: input.primaryCategory ?? categorySlugs[0] ?? null,
    };

    const imageUrls = (input.images ?? []).map(String).filter(Boolean);
    const images = imageUrls.map((url, index) => ({ url, alt: name, position: index }));

    const existing = await prisma.product.findUnique({
      where: { slug },
      include: { images: { orderBy: { position: "asc" } }, categories: { select: { slug: true } } },
    });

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
    deletedSlugs.length > 0 ||
    updates.length > 0 ||
    shopSales.length > 0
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
  const data = await snapshot(validSince, capturedAt, createdOrderIds);
  return NextResponse.json({ ...data, revision, saleResults }, { headers: NO_STORE });
}
