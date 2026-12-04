"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package, Settings, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/products", label: "Products", icon: Package, exact: false },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag, exact: false },
  { href: "/admin/settings", label: "Settings", icon: Settings, exact: false },
];

export function AdminNav({
  variant = "sidebar",
  pendingOrders = 0,
}: {
  variant?: "sidebar" | "bar";
  pendingOrders?: number;
}) {
  const pathname = usePathname();

  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  if (variant === "bar") {
    return (
      <nav className="flex gap-1 overflow-x-auto px-4 py-2 lg:hidden">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.78rem] font-medium transition-colors",
              isActive(item.href, item.exact)
                ? "bg-forest text-cream"
                : "text-muted hover:bg-shell hover:text-forest",
            )}
          >
            <item.icon className="size-3.5" aria-hidden />
            {item.label}
            {item.href === "/admin/orders" && pendingOrders > 0 && (
              <span className="rounded-full bg-clay px-1.5 text-[0.6rem] text-cream">
                {pendingOrders}
              </span>
            )}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.84rem] font-medium transition-colors",
            isActive(item.href, item.exact)
              ? "bg-cream/12 text-cream"
              : "text-cream/60 hover:bg-cream/8 hover:text-cream",
          )}
        >
          <item.icon className="size-4" aria-hidden />
          {item.label}
          {item.href === "/admin/orders" && pendingOrders > 0 && (
            <span className="ml-auto rounded-full bg-clay px-1.5 py-0.5 text-[0.62rem] font-semibold text-cream">
              {pendingOrders}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
