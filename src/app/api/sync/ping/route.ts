import { NextResponse } from "next/server";
import { syncAuthorised } from "@/lib/sync-auth";
import { getSyncRevision } from "@/lib/sync-revision";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Lightweight change detector for the desktop app's realtime watcher. */
export async function GET(request: Request) {
  if (!syncAuthorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  const revision = await getSyncRevision();
  return NextResponse.json(
    { revision, serverTime: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
