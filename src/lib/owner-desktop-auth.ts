import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { JWT_ISSUER, sessionSecret } from "@/lib/session-secret";

const AUDIENCE = "owner-desktop-session";
const OWNER_DESKTOP_ROLE = "owner-desktop";

function secret() {
  return sessionSecret("owner-desktop-session");
}

/** Short-lived owner token for the desktop app's Pricing & profit mode. */
export async function signOwnerDesktopToken(email: string) {
  return new SignJWT({ role: OWNER_DESKTOP_ROLE, email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(AUDIENCE)
    .setSubject("owner")
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret());
}

export async function verifyOwnerDesktopToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: JWT_ISSUER,
      audience: AUDIENCE,
    });
    if (payload.role !== OWNER_DESKTOP_ROLE || payload.sub !== "owner") return null;
    return { email: String(payload.email ?? "") };
  } catch {
    return null;
  }
}

export async function ownerDesktopFromRequest(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  return verifyOwnerDesktopToken(token);
}
