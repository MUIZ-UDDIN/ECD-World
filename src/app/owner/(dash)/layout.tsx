import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { OwnerBell } from "@/components/owner/owner-bell";
import { OwnerLiveRefresh } from "@/components/owner/owner-live-refresh";
import { OwnerNav } from "@/components/owner/owner-nav";
import { ownerLogoutAction } from "@/lib/owner-actions";
import { requireOwner } from "@/lib/owner-auth";
import {
  getOwnerRecentActivity,
  getUnseenActivityCount,
} from "@/lib/owner-stats";
import { getOwnerRevision } from "@/lib/sync-revision";

export const metadata: Metadata = {
  title: "Owner dashboard",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "ECD Owner", statusBarStyle: "black-translucent" },
};

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  const [unseen, recentActivity, revision] = await Promise.all([
    getUnseenActivityCount(),
    getOwnerRecentActivity(5),
    getOwnerRevision(),
  ]);

  return (
    <div className="min-h-dvh bg-cream">
      <OwnerLiveRefresh initialRevision={revision} />
      <header className="sticky top-0 z-40 border-b border-line bg-cream/92 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/owner" className="flex items-center gap-2.5">
            <Image
              src="/brand/logo-256.png"
              alt=""
              width={30}
              height={30}
              className="size-8 rounded-full object-cover ring-1 ring-line"
            />
            <span className="font-display text-lg font-semibold tracking-[-0.02em] text-forest">
              ECD
            </span>
            <span className="rounded-full bg-forest px-2 py-0.5 text-[0.52rem] font-semibold tracking-[0.2em] text-cream uppercase">
              Owner
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <OwnerBell initialUnseen={unseen} activities={recentActivity} />
            <form action={ownerLogoutAction}>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/70 px-3 py-1.5 text-[0.72rem] font-medium text-muted transition-colors hover:border-forest/30 hover:text-forest"
              >
                <LogOut className="size-3.5" aria-hidden />
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-32">
        {children}
      </main>

      <OwnerNav />
    </div>
  );
}
