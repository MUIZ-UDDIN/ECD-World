import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatPrice, timeAgo } from "@/lib/owner-format";

export type RangeKey = "7d" | "30d" | "90d" | "month" | "all" | "custom";

export const RANGE_OPTIONS: { key: Exclude<RangeKey, "custom">; label: string; short: string }[] = [
  { key: "7d", label: "Last 7 days", short: "7D" },
  { key: "30d", label: "Last 30 days", short: "30D" },
  { key: "90d", label: "Last 90 days", short: "90D" },
  { key: "month", label: "This month", short: "Month" },
  { key: "all", label: "All time", short: "All" },
];

export type RangeSelection = {
  key: RangeKey;
  label: string;
  /** YYYY-MM-DD, only for custom ranges */
  from?: string;
  to?: string;
};

export type Bucket = { key: string; label: string; start: number; end: number };

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatYmd(date: Date) {
  return dayKey(date);
}

function parseYmd(value?: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function dayLabel(date: Date) {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * Accepts ?range=7d|30d|90d|month|all or ?from=YYYY-MM-DD&to=YYYY-MM-DD.
 * Defaults to 30 days when nothing valid is supplied.
 */
export function parseRangeSelection(params: {
  range?: string;
  from?: string;
  to?: string;
}): RangeSelection {
  const fromDate = parseYmd(params.from);
  const toDate = parseYmd(params.to);
  if (fromDate && toDate) {
    const [start, end] = fromDate.getTime() <= toDate.getTime() ? [fromDate, toDate] : [toDate, fromDate];
    const sameYear = start.getFullYear() === end.getFullYear();
    const fmt = (date: Date) =>
      date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        ...(sameYear ? {} : { year: "numeric" }),
      });
    return {
      key: "custom",
      label: `${fmt(start)} – ${fmt(end)}`,
      from: formatYmd(start),
      to: formatYmd(end),
    };
  }

  const option = RANGE_OPTIONS.find((item) => item.key === params.range) ?? RANGE_OPTIONS[1];
  return { key: option.key, label: option.label };
}

export function buildBuckets(selection: RangeSelection): {
  buckets: Bucket[];
  since: Date | null;
  until: Date | null;
  label: string;
} {
  const today = startOfDay(new Date());

  if (selection.key === "custom" && selection.from && selection.to) {
    const fromDate = parseYmd(selection.from);
    const toDate = parseYmd(selection.to);
    if (fromDate && toDate) {
      const start = startOfDay(fromDate);
      const endDay = startOfDay(toDate);
      const until = new Date(endDay);
      until.setDate(until.getDate() + 1);
      const dayCount = Math.round((endDay.getTime() - start.getTime()) / 86_400_000) + 1;
      const buckets: Bucket[] = [];

      if (dayCount <= 31) {
        for (let index = 0; index < dayCount; index += 1) {
          const day = new Date(start);
          day.setDate(day.getDate() + index);
          const next = new Date(day);
          next.setDate(next.getDate() + 1);
          buckets.push({
            key: dayKey(day),
            label: dayLabel(day),
            start: day.getTime(),
            end: next.getTime(),
          });
        }
      } else if (dayCount <= 183) {
        for (let offset = 0; offset < dayCount; offset += 7) {
          const day = new Date(start);
          day.setDate(day.getDate() + offset);
          const next = new Date(start);
          next.setDate(next.getDate() + Math.min(dayCount, offset + 7));
          buckets.push({
            key: `c${offset}-${dayKey(day)}`,
            label: dayLabel(day),
            start: day.getTime(),
            end: next.getTime(),
          });
        }
      } else {
        let cursor = new Date(start);
        while (cursor.getTime() < until.getTime()) {
          const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
          const bucketEnd = monthEnd.getTime() < until.getTime() ? monthEnd : until;
          buckets.push({
            key: `m-${dayKey(cursor)}`,
            label: cursor.toLocaleDateString("en-GB", { month: "short", year: "2-digit" }),
            start: cursor.getTime(),
            end: bucketEnd.getTime(),
          });
          cursor = monthEnd;
        }
      }

      return { buckets, since: start, until, label: selection.label };
    }
  }

  if (selection.key === "7d" || selection.key === "30d") {
    const days = selection.key === "7d" ? 7 : 30;
    const buckets: Bucket[] = Array.from({ length: days }, (_, index) => {
      const start = new Date(today);
      start.setDate(start.getDate() - (days - 1 - index));
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      return {
        key: dayKey(start),
        label: dayLabel(start),
        start: start.getTime(),
        end: end.getTime(),
      };
    });
    return {
      buckets,
      since: new Date(buckets[0].start),
      until: null,
      label: selection.key === "7d" ? "Last 7 days" : "Last 30 days",
    };
  }

  if (selection.key === "month") {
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
    return { buckets, since: first, until: null, label: "This month" };
  }

  if (selection.key === "90d") {
    const buckets: Bucket[] = [];
    for (let week = 12; week >= 0; week -= 1) {
      const start = new Date(today);
      start.setDate(start.getDate() - (week * 7 + 6));
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      buckets.push({
        key: `w${week}`,
        label: dayLabel(start),
        start: start.getTime(),
        end: end.getTime(),
      });
    }
    return { buckets, since: new Date(buckets[0].start), until: null, label: "Last 90 days" };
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
  return { buckets, since: null, until: null, label: "All time" };
}

export async function getOwnerDashboard(selection: RangeSelection) {
  const { buckets, since, until, label } = buildBuckets(selection);
  const rangeWhere =
    since || until
      ? {
          createdAt: {
            ...(since ? { gte: since } : {}),
            ...(until ? { lt: until } : {}),
          },
        }
      : {};

  // Everything runs in parallel: orders only for the selected range, a tiny
  // recent-orders query, minimal product fields and one active-orders count.
  const [
    orders,
    recentOrders,
    products,
    activities,
    activeOrders,
    expenseRows,
    creditInvoiceTotal,
    creditPaymentTotal,
    creditAccountsCount,
  ] = await Promise.all([
    prisma.order.findMany({
      where: { ...rangeWhere, status: { not: "cancelled" } },
      select: {
        subtotal: true,
        paymentMethod: true,
        createdAt: true,
        items: {
          select: { productSlug: true, name: true, quantity: true, unitPrice: true },
        },
      },
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        reference: true,
        channel: true,
        status: true,
        customerName: true,
        city: true,
        paymentMethod: true,
        subtotal: true,
        quoteCount: true,
        createdAt: true,
      },
    }),
    prisma.product.findMany({
      select: { slug: true, name: true, costPrice: true, stock: true, inStock: true },
    }),
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.order.count({
      where: { status: { in: ["new", "confirmed", "packed", "shipped"] } },
    }),
    prisma.expense.aggregate({
      where: rangeWhere,
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.creditInvoice.aggregate({
      where: { account: { archived: false } },
      _sum: { subtotal: true },
    }),
    prisma.creditPayment.aggregate({
      where: { account: { archived: false } },
      _sum: { amount: true },
    }),
    prisma.creditAccount.count({ where: { archived: false } }),
  ]);

  const counted = orders;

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

  const expensesTotal = expenseRows._sum.amount ?? 0;
  const expenseCount = expenseRows._count._all;
  const creditOutstanding =
    (creditInvoiceTotal._sum.subtotal ?? 0) - (creditPaymentTotal._sum.amount ?? 0);
  return {
    range: {
      key: selection.key,
      label,
      from: selection.from,
      to: selection.to,
    },
    revenue,
    cost,
    profit: revenue - cost,
    expensesTotal,
    expenseCount,
    netProfit: revenue - cost - expensesTotal,
    creditOutstanding,
    creditAccountsCount,
    costCoverage: { known: knownItems, total: totalItems },
    rangeOrders: counted.length,
    activeOrders,
    outOfStock: products.filter((product) => !product.inStock).length,
    lowStockCount: products.filter((product) => product.stock !== null && product.stock <= 5).length,
    avgOrder: counted.length ? Math.round(revenue / counted.length) : 0,
    series,
    topProducts: [...topMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    payments: [...paymentMap.values()].sort((a, b) => b.total - a.total),
    lowStock,
    recentOrders,
    activities,
  };
}

/* --------------------------------------------------------------- expenses --- */

export async function getOwnerExpenses({
  selection,
  page = 1,
  pageSize = 25,
  q = "",
}: {
  selection: RangeSelection;
  page?: number;
  pageSize?: number;
  q?: string;
}) {
  const { since, until } = buildBuckets(selection);
  const filters: Prisma.ExpenseWhereInput[] = [];
  if (since || until) {
    filters.push({
      createdAt: {
        ...(since ? { gte: since } : {}),
        ...(until ? { lt: until } : {}),
      },
    });
  }
  const term = q.trim();
  if (term) {
    filters.push({
      OR: [
        { description: { contains: term, mode: "insensitive" } },
        { category: { contains: term, mode: "insensitive" } },
        { worker: { contains: term, mode: "insensitive" } },
      ],
    });
  }
  const where: Prisma.ExpenseWhereInput = filters.length > 0 ? { AND: filters } : {};
  const requestedPage = Math.max(1, page);
  const [total, totalRow, byCategory, firstBatch] = await Promise.all([
    prisma.expense.count({ where }),
    prisma.expense.aggregate({ where, _sum: { amount: true } }),
    prisma.expense.groupBy({
      by: ["category"],
      where,
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.expense.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (requestedPage - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(requestedPage, pages);
  const items =
    safePage === requestedPage
      ? firstBatch
      : await prisma.expense.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (safePage - 1) * pageSize,
          take: pageSize,
        });
  return {
    items,
    total,
    page: safePage,
    pages,
    pageSize,
    totalAmount: totalRow._sum.amount ?? 0,
    byCategory: byCategory
      .map((row) => ({
        category: row.category,
        amount: row._sum.amount ?? 0,
        count: row._count._all,
      }))
      .sort((a, b) => b.amount - a.amount),
  };
}

/* ----------------------------------------------------------------- credit --- */

export type OwnerCreditAccount = {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  address: string;
  notes: string;
  archived: boolean;
  archivedAt: string | null;
  createdAt: string;
  invoices: {
    id: string;
    reference: string;
    worker: string;
    notes: string;
    subtotal: number;
    remaining: number;
    createdAt: string;
    items: {
      id: string;
      clientRef: string | null;
      itemRef: string;
      productSlug: string;
      name: string;
      quantity: number;
      unitPrice: number;
      paidAmount: number;
      due: number;
    }[];
  }[];
  payments: {
    id: string;
    worker: string;
    amount: number;
    method: string;
    note: string;
    createdAt: string;
    allocations: { itemId: string; itemRef: string; itemName: string; amount: number }[];
  }[];
  invoiced: number;
  paid: number;
  balance: number;
};

export async function getOwnerCredit({ q = "" }: { q?: string }) {
  const [accounts, invoices, payments] = await Promise.all([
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
  ]);

  const term = q.trim().toLowerCase();
  const invoiceByAccount = new Map<string, typeof invoices>();
  for (const invoice of invoices) {
    const list = invoiceByAccount.get(invoice.accountId) ?? [];
    list.push(invoice);
    invoiceByAccount.set(invoice.accountId, list);
  }
  const paymentByAccount = new Map<string, typeof payments>();
  for (const payment of payments) {
    const list = paymentByAccount.get(payment.accountId) ?? [];
    list.push(payment);
    paymentByAccount.set(payment.accountId, list);
  }

  const mapped: OwnerCreditAccount[] = accounts.map((account) => {
    const accountInvoices = invoiceByAccount.get(account.id) ?? [];
    const accountPayments = paymentByAccount.get(account.id) ?? [];
    const invoiced = accountInvoices.reduce((sum, invoice) => sum + invoice.subtotal, 0);
    const paid = accountPayments.reduce((sum, payment) => sum + payment.amount, 0);
    const mappedInvoices = accountInvoices.map((invoice) => {
      const items = invoice.items.map((item) => {
        const due = Math.max(0, item.unitPrice * item.quantity - item.paidAmount);
        return {
          id: item.id,
          clientRef: item.clientRef,
          itemRef: item.clientRef ?? item.id,
          productSlug: item.productSlug,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          paidAmount: item.paidAmount,
          due,
        };
      });
      return {
        id: invoice.id,
        reference: invoice.reference,
        worker: invoice.worker,
        notes: invoice.notes,
        subtotal: invoice.subtotal,
        remaining: items.reduce((sum, item) => sum + item.due, 0),
        createdAt: invoice.createdAt.toISOString(),
        items,
      };
    });
    return {
      id: account.id,
      name: account.name,
      contactName: account.contactName,
      phone: account.phone,
      address: account.address,
      notes: account.notes,
      archived: account.archived,
      archivedAt: account.archivedAt ? account.archivedAt.toISOString() : null,
      createdAt: account.createdAt.toISOString(),
      invoices: mappedInvoices,
      payments: accountPayments.map((payment) => ({
        id: payment.id,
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
      invoiced,
      paid,
      balance: invoiced - paid,
    };
  });

  const filtered = term
    ? mapped.filter((account) => {
        const haystack = [
          account.name,
          account.contactName,
          account.phone,
          account.address,
          ...account.invoices.map((invoice) => invoice.reference),
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(term);
      })
    : mapped;

  const active = mapped.filter((account) => !account.archived);
  const suggestions = mapped
    .flatMap((account) => [
      {
        label: account.name,
        hint: [
          account.archived ? "Removed account" : "Credit account",
          account.contactName,
          account.phone,
          account.balance > 0
            ? `Owes ${formatPrice(account.balance)}`
            : account.balance < 0
              ? `Advance ${formatPrice(-account.balance)}`
              : "Settled",
        ]
          .filter(Boolean)
          .join(" · "),
        value: account.name,
      },
      ...account.invoices.map((invoice) => ({
        label: invoice.reference,
        hint: `${account.name} · ${formatPrice(invoice.subtotal)} · ${
          invoice.remaining > 0 ? `${formatPrice(invoice.remaining)} to pay` : "Paid"
        }`,
        value: invoice.reference,
      })),
    ])
    .slice(0, 120);
  return {
    accounts: filtered.sort(
      (a, b) =>
        Number(a.archived) - Number(b.archived) ||
        b.balance - a.balance ||
        a.name.localeCompare(b.name),
    ),
    totals: {
      outstanding: active.reduce((sum, account) => sum + Math.max(0, account.balance), 0),
      advances: active.reduce((sum, account) => sum + Math.max(0, -account.balance), 0),
      invoiced: active.reduce((sum, account) => sum + account.invoiced, 0),
      paid: active.reduce((sum, account) => sum + account.paid, 0),
      accounts: active.length,
      archived: mapped.length - active.length,
      withBalance: active.filter((account) => account.balance > 0).length,
    },
    suggestions,
  };
}

/** Categories with their full products for the combined expandable stock browser. */
export async function getOwnerCategoryGroups({ q = "" }: { q?: string } = {}) {
  const [categories, products] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { slug: true, name: true },
    }),
    prisma.product.findMany({
      orderBy: { name: "asc" },
      select: {
        slug: true,
        name: true,
        sku: true,
        price: true,
        costPrice: true,
        regularPrice: true,
        stock: true,
        onSale: true,
        inStock: true,
        featured: true,
        published: true,
        shortDescription: true,
        description: true,
        updatedAt: true,
        images: { orderBy: { position: "asc" }, select: { url: true, alt: true } },
        categories: { select: { slug: true, name: true } },
      },
    }),
  ]);
  const term = q.trim().toLowerCase();
  const matched = term
    ? products.filter((product) =>
        [product.name, product.sku ?? "", product.slug].join(" ").toLowerCase().includes(term),
      )
    : products;
  const groups = categories
    .map((category) => ({
      slug: category.slug,
      name: category.name,
      products: matched.filter((product) =>
        product.categories.some((item) => item.slug === category.slug),
      ),
    }))
    .filter((group) => group.products.length > 0);
  const uncategorised = matched.filter((product) => product.categories.length === 0);
  if (uncategorised.length > 0) {
    groups.push({ slug: "uncategorised", name: "Uncategorised", products: uncategorised });
  }
  const suggestionSeen = new Set<string>();
  const suggestions: { label: string; hint?: string; value: string }[] = [];
  const addSuggestion = (label: string, hint: string, value: string) => {
    const key = value.toLowerCase();
    if (!value || suggestionSeen.has(key) || suggestions.length >= 140) return;
    suggestionSeen.add(key);
    suggestions.push({ label, hint, value });
  };
  for (const category of categories) {
    addSuggestion(category.name, "Collection", category.name);
  }
  for (const product of products) {
    addSuggestion(
      product.name,
      [
        product.sku,
        product.price === null ? "On request" : formatPrice(product.price),
        product.categories.map((category) => category.name).join(", ") || "Uncategorised",
      ]
        .filter(Boolean)
        .join(" · "),
      product.name,
    );
    if (product.sku) {
      addSuggestion(product.sku, `SKU · ${product.name}`, product.sku);
    }
  }
  return {
    groups: groups.map((group) => ({ ...group, count: group.products.length })),
    totalProducts: products.length,
    matchedProducts: new Set(matched.map((product) => product.slug)).size,
    suggestions,
  };
}

export async function getOwnerOrders({
  status = "all",
  q = "",
  channel = "all",
  page = 1,
  pageSize = 10,
}: {
  status?: string;
  q?: string;
  channel?: string;
  page?: number;
  pageSize?: number;
}) {
  const term = q.trim();
  const where: Prisma.OrderWhereInput = {
    ...(status !== "all" ? { status } : {}),
    ...(channel !== "all" ? { channel } : {}),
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
  };
  const requestedPage = Math.max(1, page);
  const [total, firstBatch, searchRows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { items: true },
      skip: (requestedPage - 1) * pageSize,
      take: pageSize,
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { reference: true, customerName: true, phone: true, city: true, subtotal: true },
    }),
  ]);
  const suggestionSeen = new Set<string>();
  const suggestions: { label: string; hint?: string; value: string }[] = [];
  const addSuggestion = (label: string, hint: string, value: string) => {
    const key = value.toLowerCase();
    if (!value || suggestionSeen.has(key) || suggestions.length >= 120) return;
    suggestionSeen.add(key);
    suggestions.push({ label, hint, value });
  };
  for (const order of searchRows) {
    addSuggestion(
      order.reference,
      `${order.customerName} · ${formatPrice(order.subtotal)} · ${order.city}`,
      order.reference,
    );
    if (order.customerName && order.customerName !== "Walk-in customer") {
      addSuggestion(order.customerName, `Customer · ${order.phone} · ${order.city}`, order.customerName);
    }
    if (order.phone && order.phone !== "—") {
      addSuggestion(order.phone, `Phone · ${order.customerName}`, order.phone);
    }
    if (order.city) addSuggestion(order.city, "City", order.city);
  }
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(requestedPage, pages);
  const items =
    safePage === requestedPage
      ? firstBatch
      : await prisma.order.findMany({
          where,
          orderBy: { createdAt: "desc" },
          include: { items: true },
          skip: (safePage - 1) * pageSize,
          take: pageSize,
        });
  return { items, total, page: safePage, pages, pageSize, suggestions };
}

export async function getOwnerOrder(id: string) {
  return prisma.order.findUnique({ where: { id }, include: { items: true } });
}

export async function getOwnerStock({
  q = "",
  page = 1,
  pageSize = 20,
  category = "",
}: {
  q?: string;
  page?: number;
  pageSize?: number;
  category?: string;
}) {
  const term = q.trim();
  const categorySlug = category.trim();
  const filters: Prisma.ProductWhereInput[] = [];
  if (term) {
    filters.push({
      OR: [{ name: { contains: term } }, { sku: { contains: term } }, { slug: { contains: term } }],
    });
  }
  if (categorySlug) {
    filters.push({ categories: { some: { slug: categorySlug } } });
  }
  const where: Prisma.ProductWhereInput = filters.length > 0 ? { AND: filters } : {};
  const safePage = Math.max(1, page);
  const [total, items, totalProducts, categoryRows] = await Promise.all([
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
        regularPrice: true,
        stock: true,
        onSale: true,
        inStock: true,
        featured: true,
        published: true,
        shortDescription: true,
        description: true,
        updatedAt: true,
        categories: { select: { slug: true, name: true } },
        images: { orderBy: { position: "asc" }, select: { url: true, alt: true } },
      },
    }),
    prisma.product.count(),
    prisma.category.findMany({
      orderBy: { position: "asc" },
      select: { slug: true, name: true, _count: { select: { products: true } } },
    }),
  ]);
  const categoryCounts = categoryRows.map((row) => ({
    slug: row.slug,
    name: row.name,
    count: row._count.products,
  }));
  return { items, total, page: safePage, pageSize, categoryCounts, totalProducts };
}

export async function getUnseenActivityCount() {
  return prisma.activityLog.count({ where: { read: false } });
}

export type RecentActivityItem = {
  id: string;
  worker: string;
  action: string;
  summary: string;
  when: string;
  read: boolean;
};

export async function getOwnerRecentActivity(limit = 5): Promise<RecentActivityItem[]> {
  const items = await prisma.activityLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return items.map((item) => ({
    id: item.id,
    worker: item.worker,
    action: item.action,
    summary: item.summary,
    when: timeAgo(item.createdAt),
    read: item.read,
  }));
}

export type ActivityFilter = "all" | "orders" | "payments" | "products" | "worker" | "lowstock";

export const ACTIVITY_FILTERS: { key: ActivityFilter; label: string }[] = [
  { key: "all", label: "All activity" },
  { key: "orders", label: "Orders" },
  { key: "payments", label: "Payments" },
  { key: "products", label: "Top products" },
  { key: "worker", label: "Worker activity" },
  { key: "lowstock", label: "Low stock" },
];

export function parseActivityFilter(value?: string | null): ActivityFilter {
  return ACTIVITY_FILTERS.some((filter) => filter.key === value)
    ? (value as ActivityFilter)
    : "all";
}

export function activityFilterWhere(filter: ActivityFilter): Prisma.ActivityLogWhereInput {
  switch (filter) {
    case "orders":
      return { action: { in: ["order.created", "order.updated"] } };
    case "payments":
      return { summary: { contains: "payment", mode: "insensitive" } };
    case "products":
      return { action: { startsWith: "product." } };
    case "worker":
      return { worker: { notIn: ["Website", "Owner"] } };
    case "lowstock":
      return { summary: { contains: "stock", mode: "insensitive" } };
    default:
      return {};
  }
}

export type StaffRow = {
  id: string;
  name: string;
  username: string;
  active: boolean;
  online: boolean;
  lastLoginAt: string;
  lastSeenAt: string;
  createdAt: string;
  actions: number;
  salesCount: number;
  salesTotal: number;
};

const STAFF_ONLINE_WINDOW_MS = 75_000;

export async function getOwnerStaff(): Promise<StaffRow[]> {
  // One round trip for every staff member's counters (instead of 2 queries each).
  const [staff, actionsByStaff, legacyByWorker, salesByStaff] = await Promise.all([
    prisma.staffUser.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.activityLog.groupBy({
      by: ["staffId"],
      where: { staffId: { not: null } },
      _count: { _all: true },
    }),
    prisma.activityLog.groupBy({
      by: ["worker"],
      where: { staffId: null },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["staffId"],
      where: { channel: "shop", staffId: { not: null } },
      _count: { _all: true },
      _sum: { subtotal: true },
    }),
  ]);

  const now = Date.now();
  const actionCount = new Map<string, number>();
  for (const row of actionsByStaff) {
    if (row.staffId) actionCount.set(row.staffId, row._count._all);
  }
  const legacyCount = new Map<string, number>();
  for (const row of legacyByWorker) {
    legacyCount.set(row.worker, row._count._all);
  }
  const salesTotals = new Map<string, { count: number; total: number }>();
  for (const row of salesByStaff) {
    if (row.staffId) {
      salesTotals.set(row.staffId, {
        count: row._count._all,
        total: row._sum.subtotal ?? 0,
      });
    }
  }

  const rows = staff.map((member) => {
    const sales = salesTotals.get(member.id) ?? { count: 0, total: 0 };
    return {
      id: member.id,
      name: member.name,
      username: member.username,
      active: member.active,
      online:
        member.active &&
        member.lastSeenAt !== null &&
        now - member.lastSeenAt.getTime() < STAFF_ONLINE_WINDOW_MS,
      lastLoginAt: member.lastLoginAt ? member.lastLoginAt.toISOString() : "",
      lastSeenAt: member.lastSeenAt ? member.lastSeenAt.toISOString() : "",
      createdAt: member.createdAt.toISOString(),
      actions: (actionCount.get(member.id) ?? 0) + (legacyCount.get(member.name) ?? 0),
      salesCount: sales.count,
      salesTotal: sales.total,
    };
  });
  return rows.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
}

export async function getStaffMember(id: string) {
  const member = await prisma.staffUser.findUnique({
    where: { id },
    select: { id: true, name: true, username: true },
  });
  return member;
}

export async function getOwnerActivity({
  page = 1,
  pageSize = 25,
  filter = "all",
  memberId = "",
}: {
  page?: number;
  pageSize?: number;
  filter?: ActivityFilter;
  memberId?: string;
}) {
  const filterWhere = activityFilterWhere(filter);
  let where: Prisma.ActivityLogWhereInput = filterWhere;
  const member = memberId.trim();
  let memberStaffName: string | null = null;
  if (member) {
    const staff = await prisma.staffUser.findUnique({
      where: { id: member },
      select: { name: true },
    });
    memberStaffName = staff?.name ?? null;
    where = {
      AND: [
        filterWhere,
        {
          OR: [
            { staffId: member },
            ...(memberStaffName ? [{ worker: memberStaffName }] : []),
          ],
        },
      ],
    };
  }
  const requestedPage = Math.max(1, page);
  const [total, firstBatch] = await Promise.all([
    prisma.activityLog.count({ where }),
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (requestedPage - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(requestedPage, pages);
  const items =
    safePage === requestedPage
      ? firstBatch
      : await prisma.activityLog.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (safePage - 1) * pageSize,
          take: pageSize,
        });
  return { items, total, page: safePage, pageSize, pages };
}
