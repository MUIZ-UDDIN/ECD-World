import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  checkLoginGuard,
  clearLoginGuard,
  loginGuardKey,
  recordLoginFailure,
} from "@/lib/login-guard";
import { clientIp } from "@/lib/rate-limit";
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

  const key = loginGuardKey("staff", clientIp(request.headers), username);
  const guard = await checkLoginGuard(key);
  if (guard.locked) {
    return NextResponse.json(
      { error: guard.message },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(guard.retryAfter) } },
    );
  }

  const staff = await prisma.staffUser.findUnique({ where: { username } });
  const passwordOk = verifyStaffPassword(password, staff?.passwordHash ?? DUMMY_HASH);
  if (!staff || !passwordOk) {
    const failure = await recordLoginFailure(key);
    if (failure.locked) {
      return NextResponse.json(
        { error: failure.message },
        { status: 429, headers: { ...NO_STORE, "Retry-After": String(failure.retryAfter) } },
      );
    }
    return NextResponse.json(
      { error: `Invalid username or password. ${failure.message}` },
      { status: 401, headers: NO_STORE },
    );
  }
  if (!staff.active) {
    return NextResponse.json(
      { error: "This account is disabled. Ask the owner to enable it." },
      { status: 403, headers: NO_STORE },
    );
  }

  await clearLoginGuard(key);
  const now = new Date();
  await prisma.staffUser.update({
    where: { id: staff.id },
    data: { lastLoginAt: now, lastSeenAt: now },
  });
  const token = await signStaffToken({
    id: staff.id,
    username: staff.username,
    name: staff.name,
    tokenVersion: staff.tokenVersion,
  });
  return NextResponse.json(
    {
      ok: true,
      token,
      staff: { id: staff.id, name: staff.name, username: staff.username },
    },
    { headers: NO_STORE },
  );
}
