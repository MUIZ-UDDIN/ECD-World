import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { staffFromRequest } from "@/lib/staff-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Desktop presence ping — updates lastSeenAt so the owner sees who is online. */
export async function POST(request: Request) {
  const session = await staffFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  }
  const staff = await prisma.staffUser.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, username: true, active: true },
  });
  if (!staff || !staff.active) {
    return NextResponse.json({ error: "Account disabled." }, { status: 401 });
  }
  await prisma.staffUser.update({ where: { id: staff.id }, data: { lastSeenAt: new Date() } });
  return NextResponse.json({
    ok: true,
    staff: { id: staff.id, name: staff.name, username: staff.username },
  });
}
