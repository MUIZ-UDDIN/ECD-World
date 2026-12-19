"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDropdownPlacement } from "@/components/owner/use-dropdown-placement";
import { STATUS_LABELS } from "@/lib/owner-format";

const STATUSES = ["all", "new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export function OrdersFilter({
  active,
  q,
  channel = "all",
}: {
  active: string;
  q: string;
  channel?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { rootRef: ref, panelRef, placement, maxHeight } = useDropdownPlacement<HTMLUListElement>(open);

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

  const select = (status: string) => {
    setOpen(false);
    if (status === active) return;
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (channel !== "all") params.set("channel", channel);
    if (q) params.set("q", q);
    const query = params.toString();
    router.push(`/owner/orders${query ? `?${query}` : ""}`);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-full border bg-white/80 py-2.5 pr-3.5 pl-4 text-[0.84rem] font-medium text-forest shadow-[0_2px_10px_-6px_rgba(27,58,44,0.25)] transition-colors focus:border-forest focus:outline-none",
          open ? "border-forest/40" : "border-line",
        )}
      >
        <span className="flex items-center gap-2">
          <SlidersHorizontal className="size-3.5 text-clay" aria-hidden />
          {active === "all" ? "All statuses" : STATUS_LABELS[active] ?? active}
        </span>
        <ChevronDown
          className={cn("size-4 text-muted transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open && (
        <ul
          ref={panelRef}
          role="listbox"
          aria-label="Filter orders by status"
          style={maxHeight ? { maxHeight } : undefined}
          className={cn(
            "absolute right-0 left-0 z-30 overflow-y-auto rounded-2xl border border-line bg-white/95 p-1.5 shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)] backdrop-blur-xl",
            placement === "up" ? "bottom-full mb-2" : "top-full mt-2",
          )}
        >
          {STATUSES.map((status) => {
            const selected = status === active;
            return (
              <li key={status} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => select(status)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[0.82rem] font-medium transition-colors",
                    selected
                      ? "bg-forest text-cream"
                      : "text-ink hover:bg-shell/70 hover:text-forest",
                  )}
                >
                  {status === "all" ? "All statuses" : STATUS_LABELS[status]}
                  {selected && <Check className="size-3.5" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
