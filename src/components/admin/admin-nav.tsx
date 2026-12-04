"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  X,
} from "lucide-react";
import { logoutAction } from "@/lib/admin-actions";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/products", label: "Products", icon: Package, exact: false },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag, exact: false },
  { href: "/admin/settings", label: "Settings", icon: Settings, exact: false },
];

function usePendingCount() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/pending-count", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { count: 0 }))
      .then((data) => {
        if (!cancelled) setCount(typeof data.count === "number" ? data.count : 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return count;
}

function activeFor(pathname: string, href: string, exact: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const pathname = usePathname();
  const pending = usePendingCount();

  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.84rem] font-medium transition-colors",
            activeFor(pathname, item.href, item.exact)
              ? "bg-cream/12 text-cream"
              : "text-cream/60 hover:bg-cream/8 hover:text-cream",
          )}
        >
          <item.icon className="size-4" aria-hidden />
          {item.label}
          {item.href === "/admin/orders" && pending > 0 && (
            <span className="ml-auto rounded-full bg-clay px-1.5 py-0.5 text-[0.62rem] font-semibold text-cream">
              {pending}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

export function AdminMobileMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const pending = usePendingCount();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Open menu"}
        className="rounded-full p-2 text-cream/80 transition-colors hover:bg-cream/10 hover:text-cream"
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>

      <div
        aria-hidden={!open}
        className={cn(
          "absolute top-11 right-0 z-50 w-60 origin-top-right overflow-hidden rounded-2xl border border-cream/15 bg-forest shadow-deep transition-all duration-200 ease-out",
          open
            ? "pointer-events-auto visible scale-100 opacity-100"
            : "pointer-events-none invisible scale-95 opacity-0",
        )}
      >
          <nav className="flex flex-col p-2">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.84rem] font-medium transition-colors",
                  activeFor(pathname, item.href, item.exact)
                    ? "bg-cream/12 text-cream"
                    : "text-cream/70 hover:bg-cream/8 hover:text-cream",
                )}
              >
                <item.icon className="size-4" aria-hidden />
                {item.label}
                {item.href === "/admin/orders" && pending > 0 && (
                  <span className="ml-auto rounded-full bg-clay px-1.5 py-0.5 text-[0.62rem] font-semibold text-cream">
                    {pending}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          <Link
            href="/"
            target="_blank"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 border-t border-cream/10 px-5 py-2.5 text-[0.84rem] text-cream/70 transition-colors hover:bg-cream/8 hover:text-cream"
          >
            View site ↗
          </Link>

          <form action={logoutAction} className="border-t border-cream/10 p-2">
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.84rem] text-cream/70 transition-colors hover:bg-cream/8 hover:text-cream"
            >
              <LogOut className="size-4" aria-hidden />
              Sign out
            </button>
          </form>
        </div>
    </div>
  );
}
