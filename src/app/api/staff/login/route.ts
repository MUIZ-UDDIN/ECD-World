import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, checkRateLimit, clearRateLimit, recordFailure } from "@/lib/rate-limit";
import { signStaffToken, verifyStaffPassword } from "@/lib/staff-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!username || !password) {
    return NextResponse.json({ error: "Enter your username and password." }, { status: 422 });
  }

  const ip = clientIp(request.headers);
  const key = `staff-login:${ip}:${username}`;
  const limit = checkRateLimit(key, 10);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.` },
      { status: 429 },
    );
  }

  const staff = await prisma.staffUser.findUnique({ where: { username } });
  if (!staff || !verifyStaffPassword(password, staff.passwordHash)) {
    recordFailure(key, 15 * 60 * 1000);
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }
  if (!staff.active) {
    return NextResponse.json(
      { error: "This account is disabled. Ask the owner to enable it." },
      { status: 403 },
    );
  }

  clearRateLimit(key);
  const now = new Date();
  await prisma.staffUser.update({
    where: { id: staff.id },
    data: { lastLoginAt: now, lastSeenAt: now },
  });
  const token = await signStaffToken(staff);
  return NextResponse.json({
    ok: true,
    token,
    staff: { id: staff.id, name: staff.name, username: staff.username },
  });
}
