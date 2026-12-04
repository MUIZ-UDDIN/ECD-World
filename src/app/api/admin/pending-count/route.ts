import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Number of orders awaiting confirmation, used by the admin nav badge. */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ count: 0 }, { status: 401 });
  }
  const count = await prisma.order.count({ where: { status: "new" } });
  return NextResponse.json({ count });
}
