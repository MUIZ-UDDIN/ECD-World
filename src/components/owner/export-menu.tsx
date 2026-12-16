"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { type: "summary", label: "Summary report" },
  { type: "revenue", label: "Revenue by period" },
  { type: "orders", label: "Orders" },
  { type: "payments", label: "Payment methods" },
  { type: "products", label: "Top products" },
  { type: "stock", label: "Stock" },
  { type: "activity", label: "Activity log" },
];

export function ExportMenu({ range }: { range: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/70 px-3.5 py-2 text-[0.76rem] font-medium text-forest transition-colors hover:border-forest/30"
      >
        <Download className="size-3.5" aria-hidden />
        Export CSV
        <ChevronDown
          className={cn("size-3.5 text-muted transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-2xl border border-line bg-white/95 p-1.5 shadow-[0_18px_45px_-18px_rgba(27,58,44,0.45)] backdrop-blur-xl"
        >
          {ITEMS.map((item) => (
            <a
              key={item.type}
              role="menuitem"
              href={`/api/owner/export?type=${item.type}&range=${range}`}
              onClick={() => setOpen(false)}
              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[0.78rem] text-ink transition-colors hover:bg-shell/60"
            >
              {item.label}
              <Download className="size-3 text-muted" aria-hidden />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
