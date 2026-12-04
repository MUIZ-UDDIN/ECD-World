import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientIp, checkRateLimit, recordFailure } from "@/lib/rate-limit";

export const runtime = "nodejs";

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

async function nextReference() {
  const year = new Date().getFullYear();
  const startOfYear = new Date(year, 0, 1);
  const used = await prisma.order.findMany({
    where: { createdAt: { gte: startOfYear } },
    select: { reference: true },
  });
  const numbers = used
    .map((order) => Number.parseInt(order.reference.split("-").pop() ?? "", 10))
    .filter((value) => Number.isFinite(value));
  const next = (numbers.length ? Math.max(...numbers) : 0) + 1;
  return `ECD-${year}-${String(next).padStart(4, "0")}`;
}

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const limitKey = `order:${ip}`;
  const check = checkRateLimit(limitKey, 10);
  if (!check.ok) {
    return NextResponse.json(
      { error: "Too many orders from this address. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(check.retryAfter) } },
    );
  }
  recordFailure(limitKey, 10 * 60 * 1000);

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

  const products = await prisma.product.findMany({
    where: { slug: { in: items.map((item) => item.slug) } },
    select: { id: true, slug: true, name: true, price: true },
  });
  const bySlug = new Map(products.map((product) => [product.slug, product]));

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

  let reference = await nextReference();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await prisma.order.findUnique({ where: { reference } });
    if (!clash) break;
    const parsedNumber = Number.parseInt(reference.split("-").pop() ?? "0", 10) + 1;
    reference = `ECD-${new Date().getFullYear()}-${String(parsedNumber).padStart(4, "0")}`;
  }

  const order = await prisma.order.create({
    data: {
      reference,
      customerName: customer.customerName,
      phone: customer.phone,
      city: customer.city,
      address: customer.address,
      notes: customer.notes || null,
      paymentMethod: customer.paymentMethod,
      subtotal,
      quoteCount,
      status: "new",
      items: { create: lines },
    },
    select: { id: true, reference: true, subtotal: true, quoteCount: true },
  });

  return NextResponse.json(order, { status: 201 });
}
