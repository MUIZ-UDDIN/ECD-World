import "server-only";

import { prisma } from "@/lib/db";

export type PaymentAllocationSummary = {
  itemId: string;
  itemRef: string;
  itemName: string;
  amount: number;
};

export type AllocatePaymentInput = {
  accountId: string;
  amount: number;
  method: string;
  note: string;
  worker: string;
  staffId: string | null;
  clientRef?: string | null;
  /** Specific product lines the customer chose to pay; empty = oldest unpaid first. */
  itemRefs?: string[];
};

export type AllocatePaymentResult =
  | {
      ok: true;
      paymentId: string;
      clientRef: string | null;
      allocations: PaymentAllocationSummary[];
      unallocated: number;
    }
  | { ok: false; error: string };

/**
 * Records a credit payment and allocates it to specific product lines (by
 * item id or item clientRef). When no lines are chosen, unsettled lines are
 * paid oldest-invoice-first. Any excess becomes account advance.
 */
export async function allocateCreditPayment(
  input: AllocatePaymentInput,
): Promise<AllocatePaymentResult> {
  const amount = Math.round(Number(input.amount) || 0);
  if (amount <= 0) return { ok: false, error: "Enter an amount above zero." };

  const clientRef = input.clientRef?.trim() || null;
  if (clientRef) {
    const existing = await prisma.creditPayment.findUnique({
      where: { clientRef },
      select: { id: true },
    });
    if (existing) {
      return { ok: true, paymentId: existing.id, clientRef, allocations: [], unallocated: 0 };
    }
  }

  const account = await prisma.creditAccount.findUnique({
    where: { id: input.accountId },
    select: { id: true },
  });
  if (!account) return { ok: false, error: "Credit account not found." };

  const rows = await prisma.creditInvoiceItem.findMany({
    where: { invoice: { accountId: account.id } },
    select: {
      id: true,
      clientRef: true,
      name: true,
      quantity: true,
      unitPrice: true,
      paidAmount: true,
      position: true,
      invoice: { select: { id: true, createdAt: true } },
    },
  });
  const ordered = rows.sort((a, b) => {
    const time = a.invoice.createdAt.getTime() - b.invoice.createdAt.getTime();
    if (time !== 0) return time;
    const invoice = a.invoice.id.localeCompare(b.invoice.id);
    if (invoice !== 0) return invoice;
    return a.position - b.position || a.id.localeCompare(b.id);
  });
  const outstanding = ordered
    .map((item) => ({
      ...item,
      due: Math.max(0, item.unitPrice * item.quantity - item.paidAmount),
    }))
    .filter((item) => item.due > 0);

  const selected = new Set((input.itemRefs ?? []).map((ref) => String(ref).trim()).filter(Boolean));
  const targets = selected.size
    ? outstanding.filter(
        (item) => selected.has(item.id) || (item.clientRef ? selected.has(item.clientRef) : false),
      )
    : outstanding;

  let remaining = amount;
  const allocations: { itemId: string; itemRef: string; itemName: string; amount: number }[] = [];
  const allocate = (list: typeof outstanding) => {
    for (const item of list) {
      if (remaining <= 0) break;
      if (allocations.some((entry) => entry.itemId === item.id)) continue;
      const take = Math.min(item.due, remaining);
      if (take <= 0) continue;
      allocations.push({
        itemId: item.id,
        itemRef: item.clientRef ?? item.id,
        itemName: item.name,
        amount: take,
      });
      remaining -= take;
    }
  };
  // Selected product lines first; anything left over settles the remaining
  // unpaid products oldest-first, and only a true overpayment becomes advance.
  allocate(targets);
  if (remaining > 0) allocate(outstanding);

  const created = await prisma.$transaction(async (tx) => {
    const payment = await tx.creditPayment.create({
      data: {
        clientRef,
        accountId: account.id,
        worker: input.worker.slice(0, 60),
        staffId: input.staffId,
        amount,
        method: input.method || "Cash",
        note: input.note.slice(0, 300),
      },
      select: { id: true },
    });
    for (const allocation of allocations) {
      await tx.creditPaymentAllocation.create({
        data: {
          paymentId: payment.id,
          itemId: allocation.itemId,
          amount: allocation.amount,
        },
      });
      await tx.creditInvoiceItem.update({
        where: { id: allocation.itemId },
        data: { paidAmount: { increment: allocation.amount } },
      });
    }
    return payment;
  });

  return {
    ok: true,
    paymentId: created.id,
    clientRef,
    allocations,
    unallocated: remaining,
  };
}
