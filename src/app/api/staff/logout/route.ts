import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { staffFromRequest } from "@/lib/staff-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await staffFromRequest(request);
  if (session) {
    await prisma.staffUser.updateMany({
      where: { id: session.id },
      data: { lastSeenAt: null },
    });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
