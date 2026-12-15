import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ORDER_STATUSES = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

function authorised(request: Request) {
  const key = process.env.SYNC_KEY;
  if (!key) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token.length > 0 && token === key;
}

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

const productInclude = {
  images: { orderBy: { position: "asc" as const } },
  categories: { select: { slug: true, name: true } },
};

async function snapshot(since: Date) {
  const [products, categories, orders, settings] = await Promise.all([
    prisma.product.findMany({ orderBy: { name: "asc" }, include: productInclude }),
    prisma.category.findMany({ orderBy: { position: "asc" } }),
    prisma.order.findMany({
      where: { updatedAt: { gt: since } },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    }),
    prisma.setting.findMany(),
  ]);

  return {
    serverTime: new Date().toISOString(),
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
    settings: Object.fromEntries(settings.map((row) => [row.key, row.value])),
  };
}

/** Connectivity check for the desktop app's "Test connection" button. */
export async function GET(request: Request) {
  if (!authorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  const [products, orders, categories] = await Promise.all([
    prisma.product.count(),
    prisma.order.count(),
    prisma.category.count(),
  ]);
  return NextResponse.json({
    ok: true,
    serverTime: new Date().toISOString(),
    counts: { products, orders, categories },
  });
}

/**
 * Push local changes (products, deletions, order statuses) and pull everything
 * changed since `since`. The desktop app is the only writer of products.
 */
export async function POST(request: Request) {
  if (!authorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  let body: {
    since?: string;
    products?: ProductInput[];
    deletedSlugs?: string[];
    orderStatuses?: { id: string; status: string }[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const products = Array.isArray(body.products) ? body.products : [];
  const deletedSlugs = Array.isArray(body.deletedSlugs) ? body.deletedSlugs : [];
  const orderStatuses = Array.isArray(body.orderStatuses) ? body.orderStatuses : [];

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
  }

  // ---- apply deletions ----
  if (deletedSlugs.length > 0) {
    await prisma.product.deleteMany({ where: { slug: { in: deletedSlugs.map(String) } } });
  }

  // ---- apply order status changes ----
  for (const update of orderStatuses) {
    if (!update?.id || !ORDER_STATUSES.includes(update.status)) continue;
    await prisma.order
      .update({ where: { id: String(update.id) }, data: { status: update.status } })
      .catch(() => null);
  }

  if (products.length > 0 || deletedSlugs.length > 0 || orderStatuses.length > 0) {
    revalidatePath("/", "layout");
  }

  const sinceDate = body.since ? new Date(body.since) : new Date(0);
  const validSince = Number.isNaN(sinceDate.getTime()) ? new Date(0) : sinceDate;

  return NextResponse.json(await snapshot(validSince));
}
