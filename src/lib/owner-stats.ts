import "server-only";

import { prisma } from "@/lib/db";

const ACTIVE_STATUSES = new Set(["new", "confirmed", "packed", "shipped"]);

function dayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function getOwnerDashboard() {
  const [orders, products, activities] = await Promise.all([
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, include: { items: true } }),
    prisma.product.findMany({
      select: { slug: true, name: true, costPrice: true, stock: true, inStock: true },
    }),
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  const counted = orders.filter((order) => order.status !== "cancelled");
  const costBySlug = new Map(products.map((product) => [product.slug, product.costPrice]));

  let revenue = 0;
  let cost = 0;
  let knownItems = 0;
  let totalItems = 0;
  const topMap = new Map<string, { name: string; slug: string; quantity: number; revenue: number }>();
  const paymentMap = new Map<string, { method: string; total: number; count: number }>();

  for (const order of counted) {
    revenue += order.subtotal;

    const method = order.paymentMethod || "Unspecified";
    const payment = paymentMap.get(method) ?? { method, total: 0, count: 0 };
    payment.total += order.subtotal;
    payment.count += 1;
    paymentMap.set(method, payment);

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

  const dayTotals = new Map<string, { revenue: number; orders: number }>();
  for (const order of counted) {
    const key = dayKey(new Date(order.createdAt));
    const entry = dayTotals.get(key) ?? { revenue: 0, orders: 0 };
    entry.revenue += order.subtotal;
    entry.orders += 1;
    dayTotals.set(key, entry);
  }

  const series: { date: string; label: string; revenue: number; orders: number }[] = [];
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
    .filter((order) => new Date(order.createdAt) >= monthStart)
    .reduce((sum, order) => sum + order.subtotal, 0);

  const lowStock = products
    .filter((product) => product.stock !== null && product.stock <= 5)
    .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0))
    .slice(0, 6);

  return {
    revenue,
    cost,
    profit: revenue - cost,
    costCoverage: { known: knownItems, total: totalItems },
    orders: orders.length,
    activeOrders: orders.filter((order) => ACTIVE_STATUSES.has(order.status)).length,
    outOfStock: products.filter((product) => !product.inStock).length,
    lowStockCount: products.filter((product) => product.stock !== null && product.stock <= 5).length,
    avgOrder: counted.length ? Math.round(revenue / counted.length) : 0,
    monthRevenue,
    series,
    topProducts: [...topMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    payments: [...paymentMap.values()].sort((a, b) => b.total - a.total),
    lowStock,
    recentOrders: orders.slice(0, 5),
    activities,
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
