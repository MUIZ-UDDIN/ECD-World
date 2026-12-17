"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import {
  createOwnerSession,
  destroyOwnerSession,
  ownerConfigured,
  requireOwner,
  verifyOwnerCredentials,
} from "@/lib/owner-auth";
import { clientIp } from "@/lib/rate-limit";
import {
  checkLoginGuard,
  clearLoginGuard,
  loginGuardKey,
  recordLoginFailure,
} from "@/lib/login-guard";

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

  if (!(await verifyOwnerCredentials(email, password))) {
    const failure = await recordLoginFailure(guardKey);
    return {
      error: failure.locked
        ? failure.message
        : `Those details don't match the owner account. ${failure.message}`,
    };
  }

  await clearLoginGuard(guardKey);
  await createOwnerSession();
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
