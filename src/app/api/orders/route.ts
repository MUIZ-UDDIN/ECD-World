import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { nextOrderReference } from "@/lib/order-ref";
import { clientIp } from "@/lib/rate-limit";
import { dbConsumeRateLimit, limitKey } from "@/lib/rate-limit-db";

export const runtime = "nodejs";

const PAYMENT_METHODS = ["Cash", "Card", "Online transfer", "Cash on delivery"];

const schema = z.object({
  customerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(40),
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(600),
  notes: z.string().trim().max(1000).optional().default(""),
  paymentMethod: z.string().trim().max(60).optional().default("Cash on delivery"),
  items: z
    .array(
      z.object({
        slug: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(100),
});

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const limit = await dbConsumeRateLimit(limitKey(`order:${ip}`), 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many orders from this address. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid order" },
      { status: 422 },
    );
  }

  const { items, ...customer } = parsed.data;
  const paymentMethod = PAYMENT_METHODS.includes(customer.paymentMethod)
    ? customer.paymentMethod
    : "Cash on delivery";

  const products = await prisma.product.findMany({
    where: { slug: { in: items.map((item) => item.slug) } },
    select: { id: true, slug: true, name: true, price: true, stock: true, inStock: true },
  });
  const bySlug = new Map(products.map((product) => [product.slug, product]));

  // Refuse orders for pieces that are out of stock (stock managed from the desktop app).
  const unavailable = items.filter((item) => {
    const product = bySlug.get(item.slug);
    if (!product) return false;
    if (!product.inStock) return true;
    return product.stock !== null && product.stock < item.quantity;
  });
  if (unavailable.length > 0) {
    const names = unavailable
      .map((item) => bySlug.get(item.slug)?.name ?? item.slug)
      .join(", ");
    return NextResponse.json(
      { error: `Out of stock: ${names}. Please remove or reduce the quantity.` },
      { status: 409 },
    );
  }

  const lines = items.flatMap((item) => {
    const product = bySlug.get(item.slug);
    if (!product) return [];
    return [
      {
        productId: product.id,
        productSlug: product.slug,
        name: product.name,
        quantity: item.quantity,
        unitPrice: product.price,
      },
    ];
  });

  if (lines.length === 0) {
    return NextResponse.json({ error: "No matching products" }, { status: 422 });
  }

  const subtotal = lines.reduce(
    (sum, line) => sum + (line.unitPrice ?? 0) * line.quantity,
    0,
  );
  const quoteCount = lines.filter((line) => line.unitPrice === null).length;

  let order: { id: string; reference: string; subtotal: number; quoteCount: number } | null = null;
  for (let attempt = 0; attempt < 4 && !order; attempt += 1) {
    const reference = await nextOrderReference();
    try {
      order = await prisma.order.create({
        data: {
          reference,
          channel: "website",
          customerName: customer.customerName,
          phone: customer.phone,
          city: customer.city,
          address: customer.address,
          notes: customer.notes || null,
          paymentMethod,
          subtotal,
          quoteCount,
          status: "new",
          items: { create: lines },
        },
        select: { id: true, reference: true, subtotal: true, quoteCount: true },
      });
    } catch (error) {
      const clash =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!clash || attempt === 3) throw error;
    }
  }
  if (!order) {
    return NextResponse.json(
      { error: "Could not create the order. Please try again." },
      { status: 503 },
    );
  }

  // Decrement tracked stock so the desktop app pulls the new level.
  for (const line of lines) {
    const product = bySlug.get(line.productSlug);
    if (!product || product.stock === null) continue;
    const next = Math.max(0, product.stock - line.quantity);
    await prisma.product.update({
      where: { id: product.id },
      data: { stock: next, inStock: next > 0 },
    });
  }

  await prisma.activityLog
    .create({
      data: {
        worker: "Website",
        action: "order.created",
        entity: "order",
        entityId: order.id,
        summary: `New order ${order.reference} · ${customer.customerName} · ${
          order.subtotal > 0 ? `₨ ${order.subtotal.toLocaleString("en-PK")}` : "quote"
        } · ${paymentMethod}`,
      },
    })
    .catch(() => null);

  return NextResponse.json(order, { status: 201 });
}
