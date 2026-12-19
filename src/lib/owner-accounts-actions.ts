"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { currentOwner, hashOwnerPassword, requireOwner } from "@/lib/owner-auth";
import type { StaffActionResult } from "@/lib/owner-staff-actions";

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}

export async function ownerCreateOwnerAccountAction(input: {
  name: string;
  email: string;
  password: string;
}): Promise<StaffActionResult> {
  await requireOwner();
  const name = String(input?.name ?? "").trim().slice(0, 60) || "Owner";
  const email = String(input?.email ?? "").trim().toLowerCase();
  const password = String(input?.password ?? "");
  if (!validEmail(email)) return { ok: false, error: "Enter a valid owner email address." };
  if (password.length < 8) return { ok: false, error: "Password must be at least 8 characters." };
  const existing = await prisma.ownerUser.findUnique({ where: { email }, select: { id: true } });
  if (existing) return { ok: false, error: "An owner account with that email already exists." };
  await prisma.ownerUser.create({
    data: { name, email, passwordHash: hashOwnerPassword(password), active: true },
  });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

export async function ownerUpdateOwnerAccountAction(input: {
  ownerId: string;
  name: string;
  email: string;
  newPassword?: string;
}): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(input?.ownerId ?? "");
  const name = String(input?.name ?? "").trim().slice(0, 60) || "Owner";
  const email = String(input?.email ?? "").trim().toLowerCase();
  const newPassword = String(input?.newPassword ?? "");
  if (!id) return { ok: false, error: "Missing account." };
  if (!validEmail(email)) return { ok: false, error: "Enter a valid owner email address." };
  if (newPassword && newPassword.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  const owner = await prisma.ownerUser.findUnique({ where: { id } });
  if (!owner) return { ok: false, error: "Owner account not found." };
  if (email !== owner.email) {
    const taken = await prisma.ownerUser.findUnique({ where: { email }, select: { id: true } });
    if (taken && taken.id !== id) return { ok: false, error: "That email is already in use." };
  }
  const data: {
    name: string;
    email: string;
    passwordHash?: string;
    tokenVersion?: { increment: number };
  } = { name, email };
  if (newPassword) {
    data.passwordHash = hashOwnerPassword(newPassword);
    data.tokenVersion = { increment: 1 };
  }
  await prisma.ownerUser.update({ where: { id }, data });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

export async function ownerSetOwnerAccountActiveAction(
  ownerId: string,
  active: boolean,
): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(ownerId ?? "");
  if (!id) return { ok: false, error: "Missing account." };
  const owner = await prisma.ownerUser.findUnique({ where: { id } });
  if (!owner) return { ok: false, error: "Owner account not found." };
  if (!active) {
    const me = await currentOwner();
    if (me?.id === id) {
      return { ok: false, error: "You cannot pause the owner account you are signed in with." };
    }
    const activeCount = await prisma.ownerUser.count({ where: { active: true } });
    if (activeCount <= 1) return { ok: false, error: "Keep at least one active owner account." };
  }
  await prisma.ownerUser.update({
    where: { id },
    data: active
      ? { active: true }
      : { active: false, tokenVersion: { increment: 1 } },
  });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

export async function ownerDeleteOwnerAccountAction(
  ownerId: string,
): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(ownerId ?? "");
  if (!id) return { ok: false, error: "Missing account." };
  const me = await currentOwner();
  if (me?.id === id) return { ok: false, error: "You cannot remove the account you are signed in with." };
  const owner = await prisma.ownerUser.findUnique({ where: { id }, select: { id: true, active: true } });
  if (!owner) return { ok: false, error: "Owner account not found." };
  if (owner.active) {
    const activeCount = await prisma.ownerUser.count({ where: { active: true } });
    if (activeCount <= 1) return { ok: false, error: "Keep at least one active owner account." };
  }
  // Only the login is removed. Activity, orders, expenses and credit history stay.
  await prisma.ownerUser.delete({ where: { id } });
  revalidatePath("/owner", "layout");
  return { ok: true };
}
