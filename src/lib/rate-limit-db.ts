import "server-only";

import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";

/** Keys are hashed so IPs/usernames are not stored in clear in the limiter table. */
export function limitKey(raw: string) {
  return createHash("sha256").update(raw).digest("hex").slice(0, 48);
}

/** Persistent failed-attempt counter (logins): never consumed on success. */
export async function dbCheckRateLimit(key: string, limit: number) {
  const row = await prisma.rateLimit.findUnique({ where: { key } });
  if (!row) return { ok: true, retryAfter: 0 };
  const now = Date.now();
  if (row.resetAt.getTime() <= now) {
    await prisma.rateLimit.deleteMany({ where: { key } });
    return { ok: true, retryAfter: 0 };
  }
  if (row.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((row.resetAt.getTime() - now) / 1000) };
  }
  return { ok: true, retryAfter: 0 };
}

export async function dbRecordFailure(key: string, windowMs: number) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const existing = await prisma.rateLimit.findUnique({ where: { key } });
  if (!existing || existing.resetAt.getTime() <= now.getTime()) {
    await prisma.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, resetAt },
      update: { count: 1, resetAt },
    });
  } else {
    await prisma.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
  }
}

export async function dbClearRateLimit(key: string) {
  await prisma.rateLimit.deleteMany({ where: { key } });
}

/** Sliding-fixed window limiter that consumes one unit per request (public order form). */
export async function dbConsumeRateLimit(key: string, limit: number, windowMs: number) {
  const now = new Date();
  const freshReset = new Date(now.getTime() + windowMs);
  const existing = await prisma.rateLimit.findUnique({ where: { key } });
  let count = 1;
  let resetAt = freshReset;

  if (existing && existing.resetAt.getTime() > now.getTime()) {
    count = existing.count + 1;
    resetAt = existing.resetAt;
  }
  if (count > limit) {
    return { ok: false, retryAfter: Math.ceil((resetAt.getTime() - now.getTime()) / 1000) };
  }
  await prisma.rateLimit.upsert({
    where: { key },
    create: { key, count: 1, resetAt: freshReset },
    update: { count, resetAt },
  });
  // Opportunistic cleanup of stale buckets so the table stays tiny.
  if (Math.random() < 0.02) {
    void prisma.rateLimit
      .deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 86_400_000) } } })
      .catch(() => undefined);
  }
  return { ok: true, retryAfter: 0 };
}
