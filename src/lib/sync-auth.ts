import "server-only";

import { prisma } from "@/lib/db";
import { staffFromRequest } from "@/lib/staff-auth";
import { ownerDesktopFromRequest } from "@/lib/owner-desktop-auth";

/** Shared static key header (still required alongside a staff or owner session token). */
export function syncAuthorised(request: Request) {
  const key = process.env.SYNC_KEY;
  if (!key) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token.length > 0 && token === key;
}

export type SyncActor = {
  /** StaffUser id; null for the owner's desktop session. */
  id: string | null;
  name: string;
  username: string;
  isOwner: boolean;
};

/**
 * Per-session token sent by the desktop app as `X-Staff-Token`. The static
 * SYNC_KEY alone can never read or write data; identity is always derived
 * from this verified token. Accepts active staff sessions and the separate
 * owner desktop session (Pricing & profit mode).
 */
export async function syncStaff(request: Request): Promise<SyncActor | null> {
  const header = (request.headers.get("x-staff-token") ?? "").trim();
  if (!header) return null;

  const owner = await ownerDesktopFromRequest(
    new Request(request.url, { headers: { authorization: `Bearer ${header}` } }),
  );
  if (owner) {
    return { id: null, name: "Owner", username: "owner", isOwner: true };
  }

  const session = await staffFromRequest(
    new Request(request.url, { headers: { authorization: `Bearer ${header}` } }),
  );
  if (!session) return null;
  const staff = await prisma.staffUser.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, username: true, active: true, tokenVersion: true },
  });
  if (!staff || !staff.active || staff.tokenVersion !== session.tokenVersion) return null;
  return { id: staff.id, name: staff.name, username: staff.username, isOwner: false };
}
