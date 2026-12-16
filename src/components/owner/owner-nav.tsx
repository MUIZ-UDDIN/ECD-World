"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { History, LayoutDashboard, Package, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/owner", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/owner/orders", label: "Orders", icon: ShoppingBag, exact: false },
  { href: "/owner/stock", label: "Stock", icon: Package, exact: false },
  { href: "/owner/activity", label: "Activity", icon: History, exact: false },
];

export function OwnerNav() {
  const pathname = usePathname();

  return (
    <nav className="mx-auto flex w-full max-w-5xl gap-0.5 px-2 sm:gap-1 sm:px-6" aria-label="Owner">
      {items.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "relative flex flex-1 items-center justify-center gap-1.5 px-1 py-2.5 text-[0.74rem] font-medium whitespace-nowrap transition-colors sm:flex-none sm:px-3 sm:text-[0.8rem]",
              active ? "text-forest" : "text-muted hover:text-forest",
            )}
          >
            <item.icon className="size-3.5 shrink-0 sm:size-4" aria-hidden />
            {item.label}
            <span
              className={cn(
                "absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-clay transition-transform duration-300",
                active ? "scale-x-100" : "scale-x-0",
              )}
              aria-hidden
            />
          </Link>
        );
      })}
    </nav>
  );
}
