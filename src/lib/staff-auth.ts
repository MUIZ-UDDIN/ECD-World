import "server-only";

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

function secret() {
  const base = process.env.OWNER_SESSION_SECRET || process.env.SYNC_KEY || "ecd-owner-dev-secret";
  return new TextEncoder().encode(`${base}:staff-session`);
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

export type StaffSession = { id: string; username: string; name: string };

export async function signStaffToken(staff: StaffSession) {
  return new SignJWT({ role: "staff", username: staff.username, name: staff.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(staff.id)
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(secret());
}

export async function verifyStaffToken(token: string): Promise<StaffSession | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.role !== "staff" || typeof payload.sub !== "string") return null;
    return {
      id: payload.sub,
      username: String(payload.username ?? ""),
      name: String(payload.name ?? ""),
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
