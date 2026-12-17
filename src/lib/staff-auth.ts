import "server-only";

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { JWT_ISSUER, sessionSecret } from "@/lib/session-secret";

function secret() {
  return sessionSecret("staff-session");
}

export function hashStaffPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

export function verifyStaffPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export type StaffSession = {
  id: string;
  username: string;
  name: string;
  tokenVersion: number;
};

export async function signStaffToken(staff: StaffSession) {
  return new SignJWT({
    role: "staff",
    username: staff.username,
    name: staff.name,
    version: staff.tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience("staff-session")
    .setSubject(staff.id)
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(secret());
}

export async function verifyStaffToken(token: string): Promise<StaffSession | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: JWT_ISSUER,
      audience: "staff-session",
    });
    if (payload.role !== "staff" || typeof payload.sub !== "string") return null;
    return {
      id: payload.sub,
      username: String(payload.username ?? ""),
      name: String(payload.name ?? ""),
      tokenVersion: typeof payload.version === "number" ? payload.version : 0,
    };
  } catch {
    return null;
  }
}

export async function staffFromRequest(request: Request): Promise<StaffSession | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  return verifyStaffToken(token);
}
