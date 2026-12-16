"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/owner-auth";
import { hashStaffPassword } from "@/lib/staff-auth";

export type StaffActionResult = { ok: boolean; error?: string };

function validUsername(value: string) {
  return /^[a-z0-9][a-z0-9._-]{2,23}$/.test(value);
}

export async function ownerCreateStaffAction(input: {
  name: string;
  username: string;
  password: string;
}): Promise<StaffActionResult> {
  await requireOwner();
  const name = String(input?.name ?? "").trim().slice(0, 60);
  const username = String(input?.username ?? "").trim().toLowerCase();
  const password = String(input?.password ?? "");

  if (name.length < 2) return { ok: false, error: "Enter the worker's name." };
  if (!validUsername(username)) {
    return {
      ok: false,
      error: "Username must be 3–24 characters using letters, numbers, dots, dashes or underscores.",
    };
  }
  if (password.length < 6) return { ok: false, error: "Password must be at least 6 characters." };

  const existing = await prisma.staffUser.findUnique({ where: { username } });
  if (existing) return { ok: false, error: "That username is already taken." };

  await prisma.staffUser.create({
    data: { name, username, passwordHash: hashStaffPassword(password) },
  });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

export async function ownerResetStaffPasswordAction(
  staffId: string,
  password: string,
): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(staffId ?? "");
  const next = String(password ?? "");
  if (!id) return { ok: false, error: "Missing account." };
  if (next.length < 6) return { ok: false, error: "Password must be at least 6 characters." };
  const staff = await prisma.staffUser.findUnique({ where: { id }, select: { id: true } });
  if (!staff) return { ok: false, error: "Account not found." };
  await prisma.staffUser.update({
    where: { id },
    data: { passwordHash: hashStaffPassword(next) },
  });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

export async function ownerSetStaffActiveAction(
  staffId: string,
  active: boolean,
): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(staffId ?? "");
  if (!id) return { ok: false, error: "Missing account." };
  const staff = await prisma.staffUser.findUnique({ where: { id }, select: { id: true } });
  if (!staff) return { ok: false, error: "Account not found." };
  await prisma.staffUser.update({
    where: { id },
    data: { active: Boolean(active), ...(active ? {} : { lastSeenAt: null }) },
  });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

export async function ownerDeleteStaffAction(staffId: string): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(staffId ?? "");
  if (!id) return { ok: false, error: "Missing account." };
  await prisma.staffUser.deleteMany({ where: { id } });
  revalidatePath("/owner", "layout");
  return { ok: true };
}
