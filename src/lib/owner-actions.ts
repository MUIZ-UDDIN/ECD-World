"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import {
  createOwnerSession,
  currentOwner,
  destroyOwnerSession,
  ownerConfigured,
  requireOwner,
  verifyOwnerLogin,
} from "@/lib/owner-auth";
import { clientIp } from "@/lib/rate-limit";
import {
  checkLoginGuard,
  clearLoginGuard,
  loginGuardKey,
  recordLoginFailure,
} from "@/lib/login-guard";
import { parseRupees } from "@/lib/ledger";
import { allocateCreditPayment } from "@/lib/credit-ledger";
import {
  addExpenseCategory,
  getExpenseCategoryNames,
  removeExpenseCategory,
} from "@/lib/expense-categories";
import {
  addCreditPaymentMethod,
  getCreditPaymentMethodNames,
  pickCreditPaymentMethod,
  removeCreditPaymentMethod,
} from "@/lib/credit-payment-methods";

export type OwnerLoginState = { error?: string } | null;

export async function ownerLoginAction(
  _prev: OwnerLoginState,
  formData: FormData,
): Promise<OwnerLoginState> {
  if (!(await ownerConfigured())) {
    return { error: "Owner login is not configured yet (OWNER_EMAIL / OWNER_PASSWORD)." };
  }

  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const ip = clientIp(await headers());
  const guardKey = loginGuardKey("owner", ip, email);
  const guard = await checkLoginGuard(guardKey);
  if (guard.locked) {
    return { error: guard.message };
  }

  const owner = await verifyOwnerLogin(email, password);
  if (!owner) {
    const failure = await recordLoginFailure(guardKey);
    return {
      error: failure.locked
        ? failure.message
        : `Those details don't match an owner account. ${failure.message}`,
    };
  }

  await clearLoginGuard(guardKey);
  await createOwnerSession(owner);
  redirect("/owner");
}

export async function ownerMarkAllActivityReadAction() {
  await requireOwner();
  await prisma.activityLog.updateMany({ where: { read: false }, data: { read: true } });
  revalidatePath("/owner", "layout");
}

export async function ownerMarkActivitiesAction(ids: string[], read: boolean) {
  await requireOwner();
  const clean = (Array.isArray(ids) ? ids : []).map(String).filter(Boolean).slice(0, 500);
  if (clean.length === 0) return;
  await prisma.activityLog.updateMany({
    where: { id: { in: clean } },
    data: { read: Boolean(read) },
  });
  revalidatePath("/owner", "layout");
}

export async function ownerDeleteActivityAction(id: string) {
  await requireOwner();
  if (!id) return;
  await prisma.activityLog.deleteMany({ where: { id: String(id) } });
  revalidatePath("/owner", "layout");
}

export async function ownerDeleteActivitiesAction(args: { ids?: string[]; all?: boolean }) {
  await requireOwner();
  if (args?.all) {
    await prisma.activityLog.deleteMany();
  } else {
    const clean = (Array.isArray(args?.ids) ? args.ids : []).map(String).filter(Boolean).slice(0, 500);
    if (clean.length === 0) return;
    await prisma.activityLog.deleteMany({ where: { id: { in: clean } } });
  }
  revalidatePath("/owner", "layout");
}

export async function ownerLogoutAction() {
  await destroyOwnerSession();
  redirect("/owner/login");
}

const ORDER_STATUSES = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];
const PAYMENT_METHODS = ["Cash", "Card", "Online transfer", "Cash on delivery"];

export async function ownerUpdateOrderAction(formData: FormData) {
  await requireOwner();

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "").slice(0, 60);
  if (!id) return;

  const existing = await prisma.order.findUnique({ where: { id } });
  if (!existing) return;

  const data: { status?: string; paymentMethod?: string } = {};
  const notes: string[] = [];

  if (status && ORDER_STATUSES.includes(status) && status !== existing.status) {
    data.status = status;
    notes.push(`status ${existing.status} → ${status}`);
  }
  if (paymentMethod && PAYMENT_METHODS.includes(paymentMethod) && paymentMethod !== existing.paymentMethod) {
    data.paymentMethod = paymentMethod;
    notes.push(`payment ${existing.paymentMethod} → ${paymentMethod}`);
  }

  if (Object.keys(data).length === 0) return;

  await prisma.order.update({ where: { id }, data });
  await prisma.activityLog.create({
    data: {
      worker: "Owner",
      action: "order.updated",
      entity: "order",
      entityId: id,
      summary: `Order ${existing.reference}: ${notes.join(", ")}`,
      // The owner's own updates shouldn't appear as unread notifications.
      read: true,
    },
  });

  revalidatePath("/owner", "layout");
}

/* --------------------------------------------------------------- expenses --- */

export async function ownerAddExpenseCategoryAction(formData: FormData) {
  await requireOwner();
  await addExpenseCategory(String(formData.get("name") ?? ""));
  revalidatePath("/owner", "layout");
}

export async function ownerRemoveExpenseCategoryAction(formData: FormData) {
  await requireOwner();
  await removeExpenseCategory(String(formData.get("name") ?? ""));
  revalidatePath("/owner", "layout");
}

export async function ownerAddExpenseCategoryValueAction(name: string) {
  await requireOwner();
  const result = await addExpenseCategory(String(name ?? ""));
  revalidatePath("/owner", "layout");
  return result;
}

export async function ownerRemoveExpenseCategoryValueAction(name: string) {
  await requireOwner();
  const result = await removeExpenseCategory(String(name ?? ""));
  revalidatePath("/owner", "layout");
  return result;
}

export async function ownerAddCreditPaymentMethodAction(name: string) {
  await requireOwner();
  const result = await addCreditPaymentMethod(String(name ?? ""));
  revalidatePath("/owner", "layout");
  return result;
}

export async function ownerRemoveCreditPaymentMethodAction(name: string) {
  await requireOwner();
  const result = await removeCreditPaymentMethod(String(name ?? ""));
  revalidatePath("/owner", "layout");
  return result;
}

export async function ownerAddExpenseAction(formData: FormData) {
  await requireOwner();
  const owner = await currentOwner();
  const worker = owner?.name || "Owner";
  const category = String(formData.get("category") ?? "").trim();
  const active = await getExpenseCategoryNames();
  const amount = parseRupees(formData.get("amount"));
  const description = String(formData.get("description") ?? "").trim().slice(0, 300);
  if (!active.includes(category) || !amount) return;
  const expense = await prisma.expense.create({
    data: { category, amount, description, worker },
    select: { id: true },
  });
  await prisma.activityLog.create({
    data: {
      worker,
      action: "expense.created",
      entity: "expense",
      entityId: expense.id,
      summary: `Expense · ${category} · PKR ${amount.toLocaleString("en-PK")}${
        description ? ` · ${description}` : ""
      }`.slice(0, 300),
      read: true,
    },
  });
  revalidatePath("/owner", "layout");
}

export async function ownerDeleteExpenseAction(formData: FormData) {
  await requireOwner();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  await prisma.expense.deleteMany({ where: { id } });
  revalidatePath("/owner", "layout");
}

/* ----------------------------------------------------------------- credit --- */

export async function ownerRecordCreditPaymentAction(formData: FormData) {
  await requireOwner();
  const owner = await currentOwner();
  const accountId = String(formData.get("accountId") ?? "").trim();
  const amount = parseRupees(formData.get("amount"));
  const method = pickCreditPaymentMethod(
    await getCreditPaymentMethodNames(),
    formData.get("method"),
  );
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  const itemRefs = formData
    .getAll("itemRefs")
    .map((value) => String(value).trim())
    .filter(Boolean)
    .slice(0, 200);
  if (!accountId || !amount) return;
  const account = await prisma.creditAccount.findUnique({
    where: { id: accountId },
    select: { id: true, name: true },
  });
  if (!account) return;
  const result = await allocateCreditPayment({
    accountId: account.id,
    amount,
    method,
    note,
    worker: owner?.name || "Owner",
    staffId: null,
    itemRefs,
  });
  if (!result.ok) return;
  const paidNames = [...new Set(result.allocations.map((item) => item.itemName))].join(", ");
  await prisma.activityLog.create({
    data: {
      worker: owner?.name || "Owner",
      action: "credit.payment.received",
      entity: "creditPayment",
      entityId: result.paymentId,
      summary: `Payment received · ${account.name} · PKR ${amount.toLocaleString("en-PK")} · ${method}${
        paidNames ? ` · for ${paidNames}` : result.unallocated > 0 ? " · advance" : ""
      }`.slice(0, 300),
      read: true,
    },
  });
  revalidatePath("/owner", "layout");
}

export async function ownerArchiveCreditAccountAction(formData: FormData) {
  await requireOwner();
  const owner = await currentOwner();
  const accountId = String(formData.get("accountId") ?? "").trim();
  const archived = String(formData.get("archived") ?? "1") !== "0";
  if (!accountId) return;
  const account = await prisma.creditAccount.findUnique({
    where: { id: accountId },
    select: { id: true, name: true, archived: true },
  });
  if (!account || account.archived === archived) return;
  await prisma.creditAccount.update({
    where: { id: account.id },
    data: { archived, archivedAt: archived ? new Date() : null },
  });
  await prisma.activityLog.create({
    data: {
      worker: owner?.name || "Owner",
      action: archived ? "credit.account.archived" : "credit.account.restored",
      entity: "creditAccount",
      entityId: account.id,
      summary: `${archived ? "Removed credit account" : "Restored credit account"} “${account.name}”`,
      read: true,
    },
  });
  revalidatePath("/owner", "layout");
}
