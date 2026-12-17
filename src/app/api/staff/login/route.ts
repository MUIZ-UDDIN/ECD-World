import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import {
  dbCheckRateLimit,
  dbClearRateLimit,
  dbRecordFailure,
  limitKey,
} from "@/lib/rate-limit-db";
import { signStaffToken, verifyStaffPassword } from "@/lib/staff-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Valid scrypt-format dummy so unknown usernames cost the same as wrong passwords.
const DUMMY_HASH = `${"00".repeat(16)}:${"00".repeat(32)}`;

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  }

  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!username || !password) {
    return NextResponse.json(
      { error: "Enter your username and password." },
      { status: 422, headers: NO_STORE },
    );
  }

  const ip = clientIp(request.headers);
  const key = limitKey(`staff-login:${ip}:${username}`);
  const limit = await dbCheckRateLimit(key, 10);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.` },
      { status: 429, headers: NO_STORE },
    );
  }

  const staff = await prisma.staffUser.findUnique({ where: { username } });
  const passwordOk = verifyStaffPassword(password, staff?.passwordHash ?? DUMMY_HASH);
  if (!staff || !passwordOk) {
    await dbRecordFailure(key, 15 * 60 * 1000);
    return NextResponse.json(
      { error: "Invalid username or password." },
      { status: 401, headers: NO_STORE },
    );
  }
  if (!staff.active) {
    return NextResponse.json(
      { error: "This account is disabled. Ask the owner to enable it." },
      { status: 403, headers: NO_STORE },
    );
  }

  await dbClearRateLimit(key);
  const now = new Date();
  await prisma.staffUser.update({
    where: { id: staff.id },
    data: { lastLoginAt: now, lastSeenAt: now },
  });
  const token = await signStaffToken(staff);
  return NextResponse.json(
    {
      ok: true,
      token,
      staff: { id: staff.id, name: staff.name, username: staff.username },
    },
    { headers: NO_STORE },
  );
}
