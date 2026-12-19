import "server-only";

import { prisma } from "@/lib/db";

/** Next sequential credit invoice reference (ECD-CR-YYYY-NNNN). */
export async function nextCreditReference() {
  const year = new Date().getFullYear();
  const startOfYear = new Date(year, 0, 1);
  const used = await prisma.creditInvoice.findMany({
    where: { createdAt: { gte: startOfYear } },
    select: { reference: true },
  });
  const numbers = used
    .map((invoice) => Number.parseInt(invoice.reference.split("-").pop() ?? "", 10))
    .filter((value) => Number.isFinite(value));
  let next = (numbers.length ? Math.max(...numbers) : 0) + 1;
  let reference = `ECD-CR-${year}-${String(next).padStart(4, "0")}`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await prisma.creditInvoice.findUnique({ where: { reference }, select: { id: true } });
    if (!clash) break;
    next += 1;
    reference = `ECD-CR-${year}-${String(next).padStart(4, "0")}`;
  }
  return reference;
}

/** Next sequential order reference (ECD-YYYY-NNNN) for both website and shop orders. */
export async function nextOrderReference() {
  const year = new Date().getFullYear();
  const startOfYear = new Date(year, 0, 1);
  const used = await prisma.order.findMany({
    where: { createdAt: { gte: startOfYear } },
    select: { reference: true },
  });
  const numbers = used
    .map((order) => Number.parseInt(order.reference.split("-").pop() ?? "", 10))
    .filter((value) => Number.isFinite(value));
  let next = (numbers.length ? Math.max(...numbers) : 0) + 1;
  let reference = `ECD-${year}-${String(next).padStart(4, "0")}`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await prisma.order.findUnique({ where: { reference }, select: { id: true } });
    if (!clash) break;
    next += 1;
    reference = `ECD-${year}-${String(next).padStart(4, "0")}`;
  }
  return reference;
}
