"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/owner-auth";
import { hashStaffPassword, verifyStaffPassword } from "@/lib/staff-auth";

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
  if (password.length < 8) return { ok: false, error: "Password must be at least 8 characters." };

  const existing = await prisma.staffUser.findUnique({ where: { username } });
  if (existing) return { ok: false, error: "That username is already taken." };

  await prisma.staffUser.create({
    data: { name, username, passwordHash: hashStaffPassword(password) },
  });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

/**
 * Edit a team member (name, username) and optionally change their password.
 * Normal change requires the current password; setting resetPassword=true
 * skips that (used from the "Reset password" option when it was forgotten).
 */
export async function ownerUpdateStaffAction(input: {
  staffId: string;
  name: string;
  username: string;
  currentPassword?: string;
  newPassword?: string;
  resetPassword?: boolean;
}): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(input?.staffId ?? "");
  const name = String(input?.name ?? "").trim().slice(0, 60);
  const username = String(input?.username ?? "").trim().toLowerCase();

  if (!id) return { ok: false, error: "Missing account." };
  if (name.length < 2) return { ok: false, error: "Enter the worker's name." };
  if (!validUsername(username)) {
    return {
      ok: false,
      error: "Username must be 3–24 characters using letters, numbers, dots, dashes or underscores.",
    };
  }

  const staff = await prisma.staffUser.findUnique({ where: { id } });
  if (!staff) return { ok: false, error: "Account not found." };

  if (username !== staff.username) {
    const taken = await prisma.staffUser.findUnique({ where: { username } });
    if (taken && taken.id !== id) return { ok: false, error: "That username is already taken." };
  }

  const data: {
    name: string;
    username: string;
    passwordHash?: string;
    tokenVersion?: { increment: number };
  } = { name, username };
  const newPassword = String(input?.newPassword ?? "");
  const resetting = Boolean(input?.resetPassword);

  if (newPassword) {
    if (newPassword.length < 8) {
      return { ok: false, error: "Password must be at least 8 characters." };
    }
    if (!resetting) {
      const currentPassword = String(input?.currentPassword ?? "");
      if (!currentPassword) {
        return {
          ok: false,
          error: "Enter the current password, or use Reset password if it was forgotten.",
        };
      }
      if (!verifyStaffPassword(currentPassword, staff.passwordHash)) {
        return { ok: false, error: "Current password is incorrect." };
      }
    }
    data.passwordHash = hashStaffPassword(newPassword);
    // Revoke any existing desktop sessions for this worker.
    data.tokenVersion = { increment: 1 };
  } else if (resetting) {
    return { ok: false, error: "Enter a new password." };
  }

  await prisma.staffUser.update({ where: { id }, data });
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
    data: {
      active: Boolean(active),
      ...(active ? {} : { lastSeenAt: null, tokenVersion: { increment: 1 } }),
    },
  });
  revalidatePath("/owner", "layout");
  return { ok: true };
}

/**
 * Removes only the login account. Shop sales, website orders and activity
 * history are never deleted — they stay visible on the owner dashboard.
 */
export async function ownerDeleteStaffAction(staffId: string): Promise<StaffActionResult> {
  await requireOwner();
  const id = String(staffId ?? "");
  if (!id) return { ok: false, error: "Missing account." };
  await prisma.staffUser.deleteMany({ where: { id } });
  revalidatePath("/owner", "layout");
  return { ok: true };
}
