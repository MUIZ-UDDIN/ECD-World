import "server-only";

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { JWT_ISSUER, sessionSecret } from "@/lib/session-secret";

export const OWNER_COOKIE = "ecd_owner";
const SESSION_DAYS = 30;

const DUMMY_SALT = "00".repeat(16);
const DUMMY_HASH = Buffer.alloc(32);

function secret() {
  return sessionSecret("owner-session");
}

export function hashOwnerPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

function verifyHash(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  let expected: Buffer;
  try {
    expected = Buffer.from(hash, "hex");
  } catch {
    return false;
  }
  const candidate = scryptSync(password, salt, 32);
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

async function storedLegacyOwner() {
  const rows = await prisma.setting.findMany({
    where: { key: { in: ["owner:email", "owner:credential"] } },
  });
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return { email: map["owner:email"] ?? "", credential: map["owner:credential"] ?? "" };
}

/**
 * One-time migration: turn the original owner settings/env credential into the
 * first OwnerUser row, so owner accounts can be managed on the Team page.
 */
export async function ensureDefaultOwnerUser() {
  const count = await prisma.ownerUser.count();
  if (count > 0) return;
  const stored = await storedLegacyOwner();
  if (stored.email && stored.credential) {
    await prisma.ownerUser
      .create({
        data: {
          name: "Owner",
          email: stored.email.trim().toLowerCase(),
          passwordHash: stored.credential,
        },
      })
      .catch(() => undefined);
    return;
  }
  const envEmail = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
  const envPassword = process.env.OWNER_PASSWORD ?? "";
  if (envEmail && envPassword) {
    await prisma.ownerUser
      .create({
        data: { name: "Owner", email: envEmail, passwordHash: hashOwnerPassword(envPassword) },
      })
      .catch(() => undefined);
  }
}

export async function ownerConfigured() {
  await ensureDefaultOwnerUser();
  return (await prisma.ownerUser.count({ where: { active: true } })) > 0;
}

export type OwnerIdentity = {
  id: string;
  name: string;
  email: string;
  tokenVersion: number;
};

export async function verifyOwnerLogin(
  email: string,
  password: string,
): Promise<OwnerIdentity | null> {
  await ensureDefaultOwnerUser();
  const normalized = email.trim().toLowerCase();
  const owner = await prisma.ownerUser.findUnique({ where: { email: normalized } });
  if (!owner || !owner.active) {
    // Equal scrypt work for unknown / paused accounts.
    scryptSync(password, DUMMY_SALT, 32);
    if (!owner) return null;
    return null;
  }
  const stored = owner.passwordHash;
  const ok = verifyHash(password, stored || `${DUMMY_SALT}:${DUMMY_HASH.toString("hex")}`);
  if (!ok) return null;
  await prisma.ownerUser
    .update({ where: { id: owner.id }, data: { lastLoginAt: new Date() } })
    .catch(() => undefined);
  return {
    id: owner.id,
    name: owner.name,
    email: owner.email,
    tokenVersion: owner.tokenVersion,
  };
}

/** Kept for callers that only need yes/no. */
export async function verifyOwnerCredentials(email: string, password: string) {
  return Boolean(await verifyOwnerLogin(email, password));
}

export async function createOwnerSession(owner: { id: string; tokenVersion: number }) {
  const token = await new SignJWT({ role: "owner", version: owner.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience("owner-session")
    .setSubject(owner.id)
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

/** Verified owner for this request (active OwnerUser + matching token version). */
export async function currentOwner(): Promise<{ id: string; name: string; email: string } | null> {
  const token = (await cookies()).get(OWNER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: JWT_ISSUER,
      audience: "owner-session",
    });
    if (payload.role !== "owner" || typeof payload.sub !== "string") return null;
    const version = typeof payload.version === "number" ? payload.version : -1;
    const owner = await prisma.ownerUser.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, active: true, tokenVersion: true },
    });
    if (!owner || !owner.active || owner.tokenVersion !== version) return null;
    return { id: owner.id, name: owner.name, email: owner.email };
  } catch {
    return null;
  }
}

export async function isOwner() {
  return Boolean(await currentOwner());
}

export async function requireOwner() {
  if (!(await isOwner())) redirect("/owner/login");
}
