import { NextResponse } from "next/server";
import { syncAuthorised, syncStaff } from "@/lib/sync-auth";
import { getSyncRevision } from "@/lib/sync-revision";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

/** Lightweight change detector for the desktop app's realtime watcher. */
export async function GET(request: Request) {
  if (!syncAuthorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401, headers: NO_STORE });
  }
  const staff = await syncStaff(request);
  if (!staff) {
    return NextResponse.json(
      { error: "Staff sign-in required." },
      { status: 401, headers: NO_STORE },
    );
  }
  const revision = await getSyncRevision();
  return NextResponse.json(
    { revision, serverTime: new Date().toISOString() },
    { headers: NO_STORE },
  );
}
