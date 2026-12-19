import "server-only";

/**
 * Session signing key. There is no hard-coded fallback: OWNER_SESSION_SECRET or
 * SYNC_KEY must be configured (a short/missing secret makes auth throw instead
 * of accepting forgeable tokens).
 */
export function sessionSecret(
  context: "owner-session" | "staff-session" | "owner-desktop-session",
) {
  const base = process.env.OWNER_SESSION_SECRET || process.env.SYNC_KEY || "";
  if (base.length < 16) {
    throw new Error("Session secret is not configured.");
  }
  return new TextEncoder().encode(`${base}:${context}`);
}

export const JWT_ISSUER = "ecd-world";
