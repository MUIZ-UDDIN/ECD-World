import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isOwner } from "@/lib/owner-auth";
import {
  buildBuckets,
  parseActivityFilter,
  activityFilterWhere,
  parseRangeSelection,
} from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

type Row = unknown[];

function csvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows: Row[]) {
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function csvResponse(filename: string, rows: Row[]) {
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

function localDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localDateTime(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${localDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export async function GET(request: Request) {
  if (!(await isOwner())) {
    return new Response("Unauthorized", { status: 401 });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "summary";
  const rangeParam = url.searchParams.get("range") ?? undefined;
  const fromParam = url.searchParams.get("from") ?? undefined;
  const toParam = url.searchParams.get("to") ?? undefined;
  const customRequested = Boolean(fromParam && toParam);
  const fallback = type === "orders" && !rangeParam && !customRequested ? "all" : undefined;
  const selection = parseRangeSelection({
    range: rangeParam ?? fallback,
    from: fromParam,
    to: toParam,
  });
  const { buckets, since, until } = buildBuckets(selection);
  const rangeLabel = selection.label;
  const createdAt =
    since || until
      ? {
          ...(since ? { gte: since } : {}),
          ...(until ? { lt: until } : {}),
        }
      : undefined;
  const filenameRange =
    selection.key === "custom"
      ? `custom-${selection.from}_to_${selection.to}`
      : selection.key === "all"
        ? "all-time"
        : selection.key;
  const filename = `ecd-${type}-${filenameRange}-${localDate(new Date())}.csv`;

  if (type === "revenue") {
    const start = new Date(buckets[0].start);
    const end = new Date(buckets[buckets.length - 1].end);
    const [orders, products] = await Promise.all([
      prisma.order.findMany({
        where: { status: { not: "cancelled" }, createdAt: { gte: start, lt: end } },
        include: { items: true },
      }),
      prisma.product.findMany({ select: { slug: true, costPrice: true } }),
    ]);
    const costBySlug = new Map(products.map((product) => [product.slug, product.costPrice]));
    const totals = buckets.map(() => ({ orders: 0, revenue: 0, cost: 0 }));

    for (const order of orders) {
      const time = new Date(order.createdAt).getTime();
      const index = buckets.findIndex((bucket) => time >= bucket.start && time < bucket.end);
      if (index < 0) continue;
      totals[index].orders += 1;
      totals[index].revenue += order.subtotal;
      for (const item of order.items) {
        const unitCost = costBySlug.get(item.productSlug);
        if (item.unitPrice !== null && unitCost !== null && unitCost !== undefined) {
          totals[index].cost += unitCost * item.quantity;
        }
      }
    }

    const rows: Row[] = [
      ["Period", "From", "To", "Orders", "Revenue (PKR)", "Cost (PKR)", "Profit (PKR)"],
    ];
    buckets.forEach((bucket, index) => {
      const total = totals[index];
      rows.push([
        bucket.label,
        localDate(new Date(bucket.start)),
        localDate(new Date(bucket.end - 1)),
        total.orders,
        total.revenue,
        total.cost,
        total.revenue - total.cost,
      ]);
    });
    const sum = totals.reduce(
      (acc, item) => ({
        orders: acc.orders + item.orders,
        revenue: acc.revenue + item.revenue,
        cost: acc.cost + item.cost,
      }),
      { orders: 0, revenue: 0, cost: 0 },
    );
    rows.push([
      "Total",
      localDate(start),
      localDate(new Date(end.getTime() - 1)),
      sum.orders,
      sum.revenue,
      sum.cost,
      sum.revenue - sum.cost,
    ]);
    return csvResponse(filename, rows);
  }

  if (type === "orders") {
    const status = url.searchParams.get("status") ?? "all";
    const channel = url.searchParams.get("channel") ?? "all";
    const q = (url.searchParams.get("q") ?? "").trim();
    const where: Prisma.OrderWhereInput = {
      ...(status !== "all" ? { status } : {}),
      ...(channel !== "all" ? { channel } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(q
        ? {
            OR: [
              { reference: { contains: q } },
              { customerName: { contains: q } },
              { phone: { contains: q } },
              { city: { contains: q } },
            ],
          }
        : {}),
    };
    const [orders, products] = await Promise.all([
      prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, include: { items: true } }),
      prisma.product.findMany({ select: { slug: true, costPrice: true } }),
    ]);
    const costBySlug = new Map(products.map((product) => [product.slug, product.costPrice]));

    const rows: Row[] = [
      [
        "Reference",
        "Channel",
        "Date",
        "Status",
        "Payment method",
        "Customer",
        "Phone",
        "City",
        "Address",
        "Notes",
        "Items",
        "Subtotal (PKR)",
        "Cost (PKR)",
        "Profit (PKR)",
      ],
    ];
    for (const order of orders) {
      let cost = 0;
      let priced = 0;
      let known = 0;
      for (const item of order.items) {
        if (item.unitPrice === null) continue;
        priced += 1;
        const unitCost = costBySlug.get(item.productSlug);
        if (unitCost !== null && unitCost !== undefined) {
          known += 1;
          cost += unitCost * item.quantity;
        }
      }
      const hasCost = priced > 0 && known > 0;
      const items = order.items
        .map(
          (item) =>
            `${item.name} × ${item.quantity}${
              item.unitPrice === null ? " (on request)" : ` @ ${item.unitPrice}`
            }`,
        )
        .join("; ");
      rows.push([
        order.reference,
        order.channel === "shop" ? "Shop" : "Website",
        localDateTime(new Date(order.createdAt)),
        order.status,
        order.paymentMethod,
        order.customerName,
        order.phone,
        order.city,
        order.address,
        order.notes,
        items,
        order.subtotal,
        hasCost ? cost : "",
        hasCost ? order.subtotal - cost : "",
      ]);
    }
    return csvResponse(filename, rows);
  }

  if (type === "payments") {
    const orders = await prisma.order.findMany({
      where: { status: { not: "cancelled" }, ...(createdAt ? { createdAt } : {}) },
      select: { subtotal: true, paymentMethod: true },
    });
    const map = new Map<string, { count: number; total: number }>();
    for (const order of orders) {
      const method = order.paymentMethod || "Unspecified";
      const entry = map.get(method) ?? { count: 0, total: 0 };
      entry.count += 1;
      entry.total += order.subtotal;
      map.set(method, entry);
    }
    const rows: Row[] = [["Payment method", "Orders", "Revenue (PKR)"]];
    let count = 0;
    let total = 0;
    for (const [method, entry] of [...map.entries()].sort((a, b) => b[1].total - a[1].total)) {
      rows.push([method, entry.count, entry.total]);
      count += entry.count;
      total += entry.total;
    }
    rows.push(["Total", count, total]);
    return csvResponse(filename, rows);
  }

  if (type === "products") {
    const [orders, products] = await Promise.all([
      prisma.order.findMany({
        where: { status: { not: "cancelled" }, ...(createdAt ? { createdAt } : {}) },
        include: { items: true },
      }),
      prisma.product.findMany({ select: { slug: true, costPrice: true } }),
    ]);
    const costBySlug = new Map(products.map((product) => [product.slug, product.costPrice]));
    const map = new Map<
      string,
      { name: string; slug: string; quantity: number; revenue: number; cost: number; hasCost: boolean }
    >();
    for (const order of orders) {
      for (const item of order.items) {
        if (item.unitPrice === null) continue;
        const entry = map.get(item.productSlug) ?? {
          name: item.name,
          slug: item.productSlug,
          quantity: 0,
          revenue: 0,
          cost: 0,
          hasCost: false,
        };
        entry.quantity += item.quantity;
        entry.revenue += item.unitPrice * item.quantity;
        const unitCost = costBySlug.get(item.productSlug);
        if (unitCost !== null && unitCost !== undefined) {
          entry.hasCost = true;
          entry.cost += unitCost * item.quantity;
        }
        map.set(item.productSlug, entry);
      }
    }
    const rows: Row[] = [
      ["Product", "Slug", "Units sold", "Revenue (PKR)", "Cost (PKR)", "Profit (PKR)"],
    ];
    for (const product of [...map.values()].sort((a, b) => b.revenue - a.revenue)) {
      rows.push([
        product.name,
        product.slug,
        product.quantity,
        product.revenue,
        product.hasCost ? product.cost : "",
        product.hasCost ? product.revenue - product.cost : "",
      ]);
    }
    return csvResponse(filename, rows);
  }

  if (type === "stock") {
    const q = (url.searchParams.get("q") ?? "").trim();
    const where: Prisma.ProductWhereInput = q
      ? {
          OR: [
            { name: { contains: q } },
            { sku: { contains: q } },
            { slug: { contains: q } },
          ],
        }
      : {};
    const products = await prisma.product.findMany({ where, orderBy: { name: "asc" } });
    const rows: Row[] = [
      [
        "Product",
        "SKU",
        "Slug",
        "Price (PKR)",
        "Cost price (PKR)",
        "Stock",
        "In stock",
        "Published",
        "Updated",
      ],
    ];
    for (const product of products) {
      rows.push([
        product.name,
        product.sku,
        product.slug,
        product.price ?? "",
        product.costPrice ?? "",
        product.stock ?? "",
        product.inStock ? "Yes" : "No",
        product.published ? "Yes" : "No",
        localDateTime(new Date(product.updatedAt)),
      ]);
    }
    return csvResponse(filename, rows);
  }

  if (type === "activity") {
    const filter = parseActivityFilter(url.searchParams.get("filter"));
    const member = (url.searchParams.get("member") ?? "").trim();
    let where = activityFilterWhere(filter);
    if (member) {
      const staff = await prisma.staffUser.findUnique({
        where: { id: member },
        select: { name: true },
      });
      where = {
        AND: [
          where,
          { OR: [{ staffId: member }, ...(staff ? [{ worker: staff.name }] : [])] },
        ],
      };
    }
    const items = await prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    const rows: Row[] = [
      ["Date", "Worker", "Action", "Summary", "Entity", "Entity ID", "Read"],
    ];
    for (const item of items) {
      rows.push([
        localDateTime(new Date(item.createdAt)),
        item.worker,
        item.action,
        item.summary,
        item.entity,
        item.entityId,
        item.read ? "Yes" : "No",
      ]);
    }
    return csvResponse(filename, rows);
  }

  if (type === "expenses") {
    const q = (url.searchParams.get("q") ?? "").trim();
    const filters: Prisma.ExpenseWhereInput[] = [];
    if (createdAt) filters.push({ createdAt });
    if (q) {
      filters.push({
        OR: [
          { description: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { worker: { contains: q, mode: "insensitive" } },
        ],
      });
    }
    const expenses = await prisma.expense.findMany({
      where: filters.length > 0 ? { AND: filters } : {},
      orderBy: { createdAt: "desc" },
    });
    const rows: Row[] = [["Date", "Category", "Description", "Recorded by", "Amount (PKR)"]];
    let total = 0;
    for (const expense of expenses) {
      total += expense.amount;
      rows.push([
        localDateTime(new Date(expense.createdAt)),
        expense.category,
        expense.description,
        expense.worker,
        expense.amount,
      ]);
    }
    rows.push(["Total", "", "", "", total]);
    return csvResponse(filename, rows);
  }

  if (type === "credit") {
    const [accounts, invoices, payments] = await Promise.all([
      prisma.creditAccount.findMany({ orderBy: { name: "asc" } }),
      prisma.creditInvoice.findMany({ orderBy: { createdAt: "asc" }, include: { items: true } }),
      prisma.creditPayment.findMany({ orderBy: { createdAt: "asc" } }),
    ]);
    const invoiced = new Map<string, number>();
    const paid = new Map<string, number>();
    for (const invoice of invoices) {
      invoiced.set(invoice.accountId, (invoiced.get(invoice.accountId) ?? 0) + invoice.subtotal);
    }
    for (const payment of payments) {
      paid.set(payment.accountId, (paid.get(payment.accountId) ?? 0) + payment.amount);
    }
    const rows: Row[] = [
      [
        "Account",
        "Contact",
        "Phone",
        "Address",
        "Credit given (PKR)",
        "Payments received (PKR)",
        "Balance due (PKR)",
      ],
    ];
    for (const account of accounts) {
      const given = invoiced.get(account.id) ?? 0;
      const received = paid.get(account.id) ?? 0;
      rows.push([
        account.name,
        account.contactName,
        account.phone,
        account.address,
        given,
        received,
        given - received,
      ]);
    }
    rows.push([]);
    rows.push(["Invoice", "Account", "Date", "Recorded by", "Items", "Total (PKR)"]);
    const accountName = new Map(accounts.map((account) => [account.id, account.name]));
    for (const invoice of invoices) {
      rows.push([
        invoice.reference,
        accountName.get(invoice.accountId) ?? "",
        localDateTime(new Date(invoice.createdAt)),
        invoice.worker,
        invoice.items
          .map((item) => `${item.name} × ${item.quantity} @ ${item.unitPrice}`)
          .join("; "),
        invoice.subtotal,
      ]);
    }
    rows.push([]);
    rows.push(["Payment", "Account", "Date", "Method", "Recorded by", "Amount (PKR)", "Note"]);
    for (const payment of payments) {
      rows.push([
        "",
        accountName.get(payment.accountId) ?? "",
        localDateTime(new Date(payment.createdAt)),
        payment.method,
        payment.worker,
        payment.amount,
        payment.note,
      ]);
    }
    return csvResponse(filename, rows);
  }

  if (type === "summary") {
    const [orders, products, activeOrders, expenseRow, invoiceTotal, creditPaymentsTotal] =
      await Promise.all([
        prisma.order.findMany({
          where: { status: { not: "cancelled" }, ...(createdAt ? { createdAt } : {}) },
          include: { items: true },
        }),
        prisma.product.findMany({ select: { slug: true, costPrice: true, stock: true, inStock: true } }),
        prisma.order.count({
          where: { status: { in: ["new", "confirmed", "packed", "shipped"] } },
        }),
        prisma.expense.aggregate({
          where: createdAt ? { createdAt } : {},
          _sum: { amount: true },
          _count: { _all: true },
        }),
        prisma.creditInvoice.aggregate({ _sum: { subtotal: true } }),
        prisma.creditPayment.aggregate({ _sum: { amount: true } }),
      ]);
    const costBySlug = new Map(products.map((product) => [product.slug, product.costPrice]));
    let revenue = 0;
    let cost = 0;
    let pricedItems = 0;
    let knownItems = 0;
    const paymentMap = new Map<string, { count: number; total: number }>();
    for (const order of orders) {
      revenue += order.subtotal;
      const method = order.paymentMethod || "Unspecified";
      const entry = paymentMap.get(method) ?? { count: 0, total: 0 };
      entry.count += 1;
      entry.total += order.subtotal;
      paymentMap.set(method, entry);
      for (const item of order.items) {
        if (item.unitPrice === null) continue;
        pricedItems += 1;
        const unitCost = costBySlug.get(item.productSlug);
        if (unitCost !== null && unitCost !== undefined) {
          knownItems += 1;
          cost += unitCost * item.quantity;
        }
      }
    }
    const outOfStock = products.filter((product) => !product.inStock).length;
    const lowStock = products.filter((product) => product.stock !== null && product.stock <= 5).length;

    const rows: Row[] = [
      ["ECD World — Owner summary"],
      ["Generated", localDateTime(new Date())],
      ["Date range", rangeLabel],
      [],
      ["Metric", "Value"],
      ["Revenue (PKR)", revenue],
      ["Cost of goods (PKR)", cost],
      ["Gross profit (PKR)", revenue - cost],
      ["Shop expenses (PKR)", expenseRow._sum.amount ?? 0],
      ["Expenses entries", expenseRow._count._all],
      [
        "Net profit after expenses (PKR)",
        revenue - cost - (expenseRow._sum.amount ?? 0),
      ],
      [
        "Credit outstanding (PKR)",
        (invoiceTotal._sum.subtotal ?? 0) - (creditPaymentsTotal._sum.amount ?? 0),
      ],
      ["Orders in range", orders.length],
      ["Average order value (PKR)", orders.length ? Math.round(revenue / orders.length) : 0],
      [
        "Cost coverage",
        pricedItems === 0
          ? "No priced items"
          : `${knownItems} of ${pricedItems} priced items have a cost price`,
      ],
      ["Active orders (current)", activeOrders],
      ["Out of stock products", outOfStock],
      ["Low stock products (5 or fewer)", lowStock],
      [],
      ["Payment method", "Orders", "Revenue (PKR)"],
    ];
    let paymentCount = 0;
    let paymentTotal = 0;
    for (const [method, entry] of [...paymentMap.entries()].sort(
      (a, b) => b[1].total - a[1].total,
    )) {
      rows.push([method, entry.count, entry.total]);
      paymentCount += entry.count;
      paymentTotal += entry.total;
    }
    rows.push(["Total", paymentCount, paymentTotal]);
    return csvResponse(filename, rows);
  }

  return new Response("Unknown export type", { status: 400 });
}
