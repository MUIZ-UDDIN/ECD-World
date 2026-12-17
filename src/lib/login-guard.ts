import "server-only";

import { prisma } from "@/lib/db";
import { limitKey } from "@/lib/rate-limit-db";

export const LOGIN_MAX_ATTEMPTS = 6;
const FIRST_LOCK_MS = 60_000;
const NEXT_LOCK_MS = 30 * 60_000;

export function loginGuardKey(scope: "owner" | "staff", ip: string, username: string) {
  return limitKey(`login-guard:${scope}:${ip}:${username.trim().toLowerCase()}`);
}

function waitLabel(seconds: number) {
  if (seconds >= 60) {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  }
  return `${Math.max(1, seconds)} second${seconds === 1 ? "" : "s"}`;
}

export type GuardCheck = { locked: boolean; retryAfter: number; message?: string };

export async function checkLoginGuard(key: string): Promise<GuardCheck> {
  const row = await prisma.loginGuard.findUnique({ where: { key } });
  if (!row?.lockedUntil) return { locked: false, retryAfter: 0 };
  const ms = row.lockedUntil.getTime() - Date.now();
  if (ms <= 0) return { locked: false, retryAfter: 0 };
  const retryAfter = Math.ceil(ms / 1000);
  return {
    locked: true,
    retryAfter,
    message: `Too many attempts. Try again in ${waitLabel(retryAfter)}.`,
  };
}

export type GuardFailure = {
  locked: boolean;
  retryAfter: number;
  remaining: number;
  message: string;
};

/**
 * Records a failed login:
 *  - attempts 1–5: "N of 6 attempts remaining."
 *  - 6th failure: locks for 1 minute.
 *  - after the first lock has been served, any single wrong attempt locks for
 *    30 minutes. A successful login clears the guard completely.
 */
export async function recordLoginFailure(key: string): Promise<GuardFailure> {
  const now = new Date();
  const row = await prisma.loginGuard.findUnique({ where: { key } });
  let failures = row?.failures ?? 0;
  let lockCount = row?.lockCount ?? 0;
  let lockedUntil: Date | null = null;

  let lockMinutes = 0;
  if (lockCount >= 1) {
    lockCount += 1;
    failures = 0;
    lockMinutes = 30;
    lockedUntil = new Date(now.getTime() + NEXT_LOCK_MS);
  } else {
    failures += 1;
    if (failures >= LOGIN_MAX_ATTEMPTS) {
      lockCount = 1;
      failures = 0;
      lockMinutes = 1;
      lockedUntil = new Date(now.getTime() + FIRST_LOCK_MS);
    }
  }

  await prisma.loginGuard.upsert({
    where: { key },
    create: { key, failures, lockCount, lockedUntil },
    update: { failures, lockCount, lockedUntil },
  });

  if (lockedUntil) {
    const retryAfter = Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000);
    return {
      locked: true,
      retryAfter,
      remaining: 0,
      message: `Too many attempts. Locked for ${lockMinutes} minute${lockMinutes === 1 ? "" : "s"}.`,
    };
  }

  const remaining = Math.max(0, LOGIN_MAX_ATTEMPTS - failures);
  return {
    locked: false,
    retryAfter: 0,
    remaining,
    message: `${remaining} of ${LOGIN_MAX_ATTEMPTS} attempts remaining.`,
  };
}

export async function clearLoginGuard(key: string) {
  await prisma.loginGuard.deleteMany({ where: { key } });
}
