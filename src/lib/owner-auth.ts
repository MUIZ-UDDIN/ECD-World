import "server-only";

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";

export const OWNER_COOKIE = "ecd_owner";
const SESSION_DAYS = 30;

import { JWT_ISSUER, sessionSecret } from "@/lib/session-secret";

function secret() {
  return sessionSecret("owner-session");
}

export function hashOwnerPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

async function storedOwner() {
  const rows = await prisma.setting.findMany({
    where: { key: { in: ["owner:email", "owner:credential"] } },
  });
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return { email: map["owner:email"] ?? "", credential: map["owner:credential"] ?? "" };
}

export async function ownerConfigured() {
  const stored = await storedOwner();
  if (stored.email && stored.credential) return true;
  return Boolean(process.env.OWNER_EMAIL && process.env.OWNER_PASSWORD);
}

/**
 * Credentials live in the database (Settings table, scrypt hash) so the owner
 * can be seeded without touching Vercel env vars. Env vars remain a fallback.
 */
export async function verifyOwnerCredentials(email: string, password: string) {
  const stored = await storedOwner();

  if (stored.email && stored.credential) {
    const emailOk = email.trim().toLowerCase() === stored.email.trim().toLowerCase();
    const [salt, hash] = stored.credential.split(":");
    if (!emailOk || !salt || !hash) return false;
    const candidate = scryptSync(password, salt, 32);
    const expected = Buffer.from(hash, "hex");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  }

  const expectedEmail = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
  const expectedPassword = process.env.OWNER_PASSWORD ?? "";
  if (!expectedEmail || !expectedPassword) return false;

  const emailOk = email.trim().toLowerCase() === expectedEmail;
  const a = Buffer.from(password);
  const b = Buffer.from(expectedPassword);
  const passOk = a.length === b.length && timingSafeEqual(a, b);
  return emailOk && passOk;
}

export async function createOwnerSession() {
  const token = await new SignJWT({ role: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience("owner-session")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());

  const store = await cookies();
  store.set(OWNER_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function destroyOwnerSession() {
  const store = await cookies();
  store.delete(OWNER_COOKIE);
}

export async function isOwner() {
  const token = (await cookies()).get(OWNER_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: JWT_ISSUER,
      audience: "owner-session",
    });
    return payload.role === "owner";
  } catch {
    return false;
  }
}

export async function requireOwner() {
  if (!(await isOwner())) redirect("/owner/login");
}
