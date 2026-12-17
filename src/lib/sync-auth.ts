import "server-only";

import { prisma } from "@/lib/db";
import { staffFromRequest } from "@/lib/staff-auth";

/** Shared static key header (still required alongside a staff session token). */
export function syncAuthorised(request: Request) {
  const key = process.env.SYNC_KEY;
  if (!key) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token.length > 0 && token === key;
}

/**
 * Per-staff session token sent by the desktop app as `X-Staff-Token`.
 * The static SYNC_KEY alone can never read or write data; identity (worker
 * name / staffId) is always derived from this verified token.
 */
export async function syncStaff(request: Request) {
  const header = request.headers.get("x-staff-token") ?? "";
  const token = header.trim();
  if (!token) return null;
  const session = await staffFromRequest(
    new Request(request.url, { headers: { authorization: `Bearer ${token}` } }),
  );
  if (!session) return null;
  const staff = await prisma.staffUser.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, username: true, active: true, tokenVersion: true },
  });
  if (!staff || !staff.active || staff.tokenVersion !== session.tokenVersion) return null;
  return { id: staff.id, name: staff.name, username: staff.username };
}
