import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { logoutAction } from "@/lib/admin-actions";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const pendingOrders = await prisma.order.count({ where: { status: "new" } });

  return (
    <div className="min-h-dvh bg-shell/40">
      <header className="flex items-center justify-between border-b border-line bg-forest px-4 py-3 text-cream lg:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <span className="font-display text-lg font-semibold">ECD</span>
          <span className="text-[0.55rem] tracking-[0.3em] text-cream/60 uppercase">Admin</span>
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            aria-label="Sign out"
            className="rounded-full p-2 text-cream/70 hover:bg-cream/10 hover:text-cream"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </form>
      </header>

      <div className="lg:flex">
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:bg-forest">
          <div className="border-b border-cream/10 px-5 py-5">
            <Link href="/admin" className="flex items-baseline gap-2">
              <span className="font-display text-xl font-semibold tracking-[-0.03em] text-cream">
                ECD
              </span>
              <span className="text-[0.55rem] font-semibold tracking-[0.3em] text-cream/50 uppercase">
                Admin
              </span>
            </Link>
          </div>

          <div className="flex-1 overflow-y-auto">
            <AdminNav pendingOrders={pendingOrders} />
          </div>

          <div className="border-t border-cream/10 p-3">
            <p className="truncate px-3 pb-2 text-[0.68rem] text-cream/40">{admin.email}</p>
            <Link
              href="/"
              target="_blank"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-[0.8rem] text-cream/60 transition-colors hover:bg-cream/8 hover:text-cream"
            >
              View site ↗
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[0.8rem] text-cream/60 transition-colors hover:bg-cream/8 hover:text-cream"
              >
                <LogOut className="size-3.5" aria-hidden />
                Sign out
              </button>
            </form>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="border-b border-line bg-cream lg:hidden">
            <AdminNav variant="bar" pendingOrders={pendingOrders} />
          </div>
          <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">{children}</main>
        </div>
      </div>
    </div>
  );
}
