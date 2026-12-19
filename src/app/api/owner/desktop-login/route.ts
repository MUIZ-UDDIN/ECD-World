import { NextResponse } from "next/server";
import { ownerConfigured, verifyOwnerCredentials } from "@/lib/owner-auth";
import { signOwnerDesktopToken } from "@/lib/owner-desktop-auth";
import { clientIp } from "@/lib/rate-limit";
import {
  checkLoginGuard,
  clearLoginGuard,
  loginGuardKey,
  recordLoginFailure,
} from "@/lib/login-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Owner sign-in for the desktop app's Pricing & profit mode. Shares the same
 * escalating LoginGuard as the website owner login (6 tries -> 1 min, then a
 * single wrong try -> 30 min). Returns a short-lived owner-desktop JWT.
 */
export async function POST(request: Request) {
  if (!(await ownerConfigured())) {
    return NextResponse.json(
      { error: "Owner login is not configured yet." },
      { status: 503, headers: NO_STORE },
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  }

  const email = String(body.email ?? "").trim();
  const password = String(body.password ?? "");
  if (!email || !password) {
    return NextResponse.json(
      { error: "Enter the owner email and password." },
      { status: 422, headers: NO_STORE },
    );
  }

  const guardKey = loginGuardKey("owner", clientIp(request.headers), email);
  const guard = await checkLoginGuard(guardKey);
  if (guard.locked) {
    return NextResponse.json(
      { error: guard.message },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(guard.retryAfter) } },
    );
  }

  if (!(await verifyOwnerCredentials(email, password))) {
    const failure = await recordLoginFailure(guardKey);
    return NextResponse.json(
      {
        error: failure.locked
          ? failure.message
          : `Those details don't match the owner account. ${failure.message}`,
      },
      {
        status: failure.locked ? 429 : 401,
        headers: failure.locked
          ? { ...NO_STORE, "Retry-After": String(failure.retryAfter) }
          : NO_STORE,
      },
    );
  }

  await clearLoginGuard(guardKey);
  const token = await signOwnerDesktopToken(email.toLowerCase());
  return NextResponse.json(
    {
      ok: true,
      token,
      owner: { name: "Owner", username: "owner" },
    },
    { headers: NO_STORE },
  );
}
