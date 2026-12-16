import "server-only";

import { prisma } from "@/lib/db";

const ACTIVE_STATUSES = new Set(["new", "confirmed", "packed", "shipped"]);

export type RangeKey = "7d" | "30d" | "90d" | "month" | "all";

export const RANGE_OPTIONS: { key: RangeKey; label: string; short: string }[] = [
  { key: "7d", label: "Last 7 days", short: "7D" },
  { key: "30d", label: "Last 30 days", short: "30D" },
  { key: "90d", label: "Last 90 days", short: "90D" },
  { key: "month", label: "This month", short: "Month" },
  { key: "all", label: "All time", short: "All" },
];

export function parseRange(input?: string): RangeKey {
  return RANGE_OPTIONS.some((option) => option.key === input) ? (input as RangeKey) : "30d";
}

function dayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export type Bucket = { key: string; label: string; start: number; end: number };

export function buildBuckets(range: RangeKey): { buckets: Bucket[]; since: Date | null; label: string } {
  const today = startOfDay(new Date());

  if (range === "7d" || range === "30d") {
    const days = range === "7d" ? 7 : 30;
    const buckets: Bucket[] = Array.from({ length: days }, (_, index) => {
      const start = new Date(today);
      start.setDate(start.getDate() - (days - 1 - index));
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      return {
        key: dayKey(start),
        label: start.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
        start: start.getTime(),
        end: end.getTime(),
      };
    });
    return {
      buckets,
      since: new Date(buckets[0].start),
      label: range === "7d" ? "Last 7 days" : "Last 30 days",
    };
  }

  if (range === "month") {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    const count = today.getDate();
    const buckets: Bucket[] = Array.from({ length: count }, (_, index) => {
      const start = new Date(first);
      start.setDate(1 + index);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      return {
        key: dayKey(start),
        label: String(1 + index),
        start: start.getTime(),
        end: end.getTime(),
      };
    });
    return { buckets, since: first, label: "This month" };
  }

  if (range === "90d") {
    const buckets: Bucket[] = [];
    for (let week = 12; week >= 0; week -= 1) {
      const start = new Date(today);
      start.setDate(start.getDate() - (week * 7 + 6));
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      buckets.push({
        key: `w${week}`,
        label: start.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
        start: start.getTime(),
        end: end.getTime(),
      });
    }
    return { buckets, since: new Date(buckets[0].start), label: "Last 90 days" };
  }

  const buckets: Bucket[] = [];
  for (let month = 11; month >= 0; month -= 1) {
    const start = new Date(today.getFullYear(), today.getMonth() - month, 1);
    const end = new Date(today.getFullYear(), today.getMonth() - month + 1, 1);
    buckets.push({
      key: `${start.getFullYear()}-${start.getMonth()}`,
      label: start.toLocaleDateString("en-GB", { month: "short" }),
      start: start.getTime(),
      end: end.getTime(),
    });
  }
  return { buckets, since: null, label: "All time" };
}

export async function getOwnerDashboard(range: RangeKey = "30d") {
  const { buckets, since, label } = buildBuckets(range);

  const [orders, products, activities] = await Promise.all([
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, include: { items: true } }),
    prisma.product.findMany({
      select: { slug: true, name: true, costPrice: true, stock: true, inStock: true },
    }),
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  const allCounted = orders.filter((order) => order.status !== "cancelled");
  const counted = since
    ? allCounted.filter((order) => new Date(order.createdAt) >= since)
    : allCounted;

  const costBySlug = new Map(products.map((product) => [product.slug, product.costPrice]));

  let revenue = 0;
  let cost = 0;
  let knownItems = 0;
  let totalItems = 0;
  const topMap = new Map<string, { name: string; slug: string; quantity: number; revenue: number }>();
  const paymentMap = new Map<string, { method: string; total: number; count: number }>();
  const bucketTotals = buckets.map(() => ({ revenue: 0, orders: 0 }));

  for (const order of counted) {
    revenue += order.subtotal;

    const method = order.paymentMethod || "Unspecified";
    const payment = paymentMap.get(method) ?? { method, total: 0, count: 0 };
    payment.total += order.subtotal;
    payment.count += 1;
    paymentMap.set(method, payment);

    const time = new Date(order.createdAt).getTime();
    const bucketIndex = buckets.findIndex((bucket) => time >= bucket.start && time < bucket.end);
    if (bucketIndex >= 0) {
      bucketTotals[bucketIndex].revenue += order.subtotal;
      bucketTotals[bucketIndex].orders += 1;
    }

    for (const item of order.items) {
      if (item.unitPrice === null) continue;
      totalItems += 1;
      const unitCost = costBySlug.get(item.productSlug);
      if (unitCost !== null && unitCost !== undefined) {
        cost += unitCost * item.quantity;
        knownItems += 1;
      }
      const top = topMap.get(item.productSlug) ?? {
        name: item.name,
        slug: item.productSlug,
        quantity: 0,
        revenue: 0,
      };
      top.quantity += item.quantity;
      top.revenue += item.unitPrice * item.quantity;
      topMap.set(item.productSlug, top);
    }
  }

  const series = buckets.map((bucket, index) => ({
    key: bucket.key,
    date: bucket.key,
    label: bucket.label,
    revenue: bucketTotals[index].revenue,
    orders: bucketTotals[index].orders,
  }));

  const lowStock = products
    .filter((product) => product.stock !== null && product.stock <= 5)
    .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0))
    .slice(0, 6);

  return {
    range: { key: range, label },
    revenue,
    cost,
    profit: revenue - cost,
    costCoverage: { known: knownItems, total: totalItems },
    orders: orders.length,
    rangeOrders: counted.length,
    activeOrders: orders.filter((order) => ACTIVE_STATUSES.has(order.status)).length,
    outOfStock: products.filter((product) => !product.inStock).length,
    lowStockCount: products.filter((product) => product.stock !== null && product.stock <= 5).length,
    avgOrder: counted.length ? Math.round(revenue / counted.length) : 0,
    series,
    topProducts: [...topMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    payments: [...paymentMap.values()].sort((a, b) => b.total - a.total),
    lowStock,
    recentOrders: orders.slice(0, 5),
    activities,
    ordersAll: orders,
  };
}

export async function getOwnerOrders({ status = "all", q = "" }: { status?: string; q?: string }) {
  const term = q.trim();
  const orders = await prisma.order.findMany({
    where: {
      ...(status !== "all" ? { status } : {}),
      ...(term
        ? {
            OR: [
              { reference: { contains: term } },
              { customerName: { contains: term } },
              { phone: { contains: term } },
              { city: { contains: term } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { items: true },
  });
  return orders;
}

export async function getOwnerOrder(id: string) {
  return prisma.order.findUnique({ where: { id }, include: { items: true } });
}

export async function getOwnerStock({
  q = "",
  page = 1,
  pageSize = 20,
}: {
  q?: string;
  page?: number;
  pageSize?: number;
}) {
  const term = q.trim();
  const where = term
    ? {
        OR: [{ name: { contains: term } }, { sku: { contains: term } }, { slug: { contains: term } }],
      }
    : {};
  const safePage = Math.max(1, page);
  const [total, items] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      select: {
        slug: true,
        name: true,
        sku: true,
        price: true,
        costPrice: true,
        stock: true,
        inStock: true,
        published: true,
        updatedAt: true,
        images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
      },
    }),
  ]);
  return { items, total, page: safePage, pageSize };
}

export async function getUnseenActivityCount() {
  const seen = await prisma.setting.findUnique({ where: { key: "owner:activitySeenAt" } });
  const seenAt = seen?.value ? new Date(seen.value) : null;
  return prisma.activityLog.count({
    where: {
      worker: { not: "Owner" },
      ...(seenAt && !Number.isNaN(seenAt.getTime()) ? { createdAt: { gt: seenAt } } : {}),
    },
  });
}

export async function getOwnerActivity({ page = 1, pageSize = 25 }: { page?: number; pageSize?: number }) {
  const safePage = Math.max(1, page);
  const [total, items] = await Promise.all([
    prisma.activityLog.count(),
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      skip: (safePage - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items, total, page: safePage, pageSize };
}
