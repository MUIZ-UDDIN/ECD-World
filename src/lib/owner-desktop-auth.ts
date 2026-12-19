import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { JWT_ISSUER, sessionSecret } from "@/lib/session-secret";

const AUDIENCE = "owner-desktop-session";
const OWNER_DESKTOP_ROLE = "owner-desktop";

function secret() {
  return sessionSecret("owner-desktop-session");
}

export type OwnerDesktopIdentity = {
  id: string;
  name: string;
  email: string;
  tokenVersion: number;
};

/** Short-lived owner token for the desktop app's Pricing & profit mode. */
export async function signOwnerDesktopToken(owner: OwnerDesktopIdentity) {
  return new SignJWT({
    role: OWNER_DESKTOP_ROLE,
    email: owner.email,
    name: owner.name,
    version: owner.tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(owner.id)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret());
}

export async function verifyOwnerDesktopToken(
  token: string,
): Promise<OwnerDesktopIdentity | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: JWT_ISSUER,
      audience: AUDIENCE,
    });
    if (payload.role !== OWNER_DESKTOP_ROLE || typeof payload.sub !== "string") return null;
    return {
      id: payload.sub,
      email: String(payload.email ?? ""),
      name: String(payload.name ?? "Owner"),
      tokenVersion: typeof payload.version === "number" ? payload.version : 0,
    };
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
