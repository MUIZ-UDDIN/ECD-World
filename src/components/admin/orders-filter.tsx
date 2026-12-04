"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

const STATUSES = ["all", "new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export function OrdersFilter({
  active,
  counts,
  total,
}: {
  active: string;
  counts: Record<string, number>;
  total: number;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-4 py-2 text-[0.8rem] font-medium text-forest transition-colors hover:border-forest/30"
      >
        <SlidersHorizontal className="size-3.5" aria-hidden />
        <span className="capitalize">{active === "all" ? "All orders" : active}</span>
        <ChevronDown
          className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")}
          aria-hidden
        />
      </button>

      <div
        className={cn(
          "absolute top-11 left-0 z-40 w-52 origin-top-left overflow-hidden rounded-xl border border-line bg-cream shadow-lift transition-all duration-200 ease-out",
          open
            ? "pointer-events-auto visible scale-100 opacity-100"
            : "pointer-events-none invisible scale-95 opacity-0",
        )}
      >
        {STATUSES.map((status) => {
          const count = status === "all" ? total : (counts[status] ?? 0);
          return (
            <Link
              key={status}
              href={status === "all" ? "/admin/orders" : `/admin/orders?status=${status}`}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center justify-between px-3.5 py-2 text-[0.8rem] capitalize transition-colors",
                active === status
                  ? "bg-forest text-cream"
                  : "text-forest hover:bg-shell",
              )}
            >
              {status}
              <span className="text-[0.7rem] opacity-60">{count}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
