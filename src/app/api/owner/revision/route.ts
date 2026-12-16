import { NextResponse } from "next/server";
import { isOwner } from "@/lib/owner-auth";
import { getSyncRevision } from "@/lib/sync-revision";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Lets the open owner dashboard refresh itself when data changes. */
export async function GET() {
  if (!(await isOwner())) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  const revision = await getSyncRevision();
  return NextResponse.json(
    { revision },
    { headers: { "Cache-Control": "no-store" } },
  );
}
