"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  History,
  LayoutDashboard,
  Package,
  Receipt,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/owner", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/owner/orders", label: "Orders", icon: ShoppingBag, exact: false },
  { href: "/owner/stock", label: "Stock", icon: Package, exact: false },
  { href: "/owner/credit", label: "Credit", icon: Wallet, exact: false },
  { href: "/owner/expenses", label: "Expenses", icon: Receipt, exact: false },
  { href: "/owner/team", label: "Team", icon: Users, exact: false },
  { href: "/owner/activity", label: "Activity", icon: History, exact: false },
];

export function OwnerNav() {
  const pathname = usePathname();

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
      <nav
        aria-label="Owner"
        className="pointer-events-auto flex w-full max-w-sm items-center gap-0.5 rounded-3xl border border-line/80 bg-white/85 p-1.5 shadow-[0_18px_45px_-16px_rgba(27,58,44,0.5)] backdrop-blur-xl supports-[backdrop-filter]:bg-white/70 sm:w-auto sm:max-w-none sm:gap-1 sm:rounded-full"
      >
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-[0.54rem] leading-none font-medium whitespace-nowrap transition-all duration-200 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:py-2.5 sm:text-[0.8rem]",
                active
                  ? "bg-forest text-cream shadow-[0_6px_18px_-8px_rgba(27,58,44,0.85)]"
                  : "text-muted hover:bg-shell/70 hover:text-forest",
              )}
            >
              <item.icon className="size-4 shrink-0" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
