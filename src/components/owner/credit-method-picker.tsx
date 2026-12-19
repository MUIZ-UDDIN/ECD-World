"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDropdownPlacement } from "@/components/owner/use-dropdown-placement";
import {
  ownerAddCreditPaymentMethodAction,
  ownerRemoveCreditPaymentMethodAction,
} from "@/lib/owner-actions";

/**
 * Credit payment method picker: searchable dropdown combining method selection
 * with management (delete icon on every method, create-if-missing option).
 */
export function CreditMethodPicker({
  methods,
  initial,
  accountName,
}: {
  methods: string[];
  initial?: string;
  accountName?: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(methods);
  const [selected, setSelected] = useState(initial ?? methods[0] ?? "");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busyName, setBusyName] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const { rootRef, panelRef, placement, maxHeight } = useDropdownPlacement(open);

  useEffect(() => {
    setItems(methods);
    setSelected((current) => {
      const match = methods.find((item) => item.toLowerCase() === current.toLowerCase());
      return match ?? methods[0] ?? "";
    });
  }, [methods]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchRef.current?.focus(), 30);
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const term = query.trim();
  const filtered = useMemo(() => {
    if (!term) return items;
    const lower = term.toLowerCase();
    return items.filter((item) => item.toLowerCase().includes(lower));
  }, [items, term]);
  const exactMatch = items.some((item) => item.toLowerCase() === term.toLowerCase());
  const canAdd = term.length >= 2 && !exactMatch;

  const addMethod = async () => {
    if (!canAdd || adding) return;
    setAdding(true);
    setError(null);
    try {
      const result = await ownerAddCreditPaymentMethodAction(term);
      if (!result.ok || !result.name) {
        setError(result.error ?? "Could not add the payment method.");
        return;
      }
      const created = result.name;
      setItems((current) =>
        current.some((item) => item.toLowerCase() === created.toLowerCase())
          ? current
          : [...current, created],
      );
      setSelected(created);
      setQuery("");
      setOpen(false);
      router.refresh();
    } finally {
      setAdding(false);
    }
  };

  const removeMethod = async (name: string) => {
    if (busyName) return;
    setBusyName(name);
    setError(null);
    try {
      const result = await ownerRemoveCreditPaymentMethodAction(name);
      if (!result.ok) {
        setError(result.error ?? "Could not remove the payment method.");
        return;
      }
      setItems((current) => {
        const next = current.filter((item) => item !== name);
        setSelected((previous) => (previous === name ? next[0] ?? "" : previous));
        return next;
      });
      router.refresh();
    } finally {
      setBusyName(null);
    }
  };

  const triggerLabel = accountName ? `Payment method for ${accountName}` : "Payment method";

  return (
    <div ref={rootRef} className="relative">
      <input type="hidden" name="method" value={selected} />
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          setError(null);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={triggerLabel}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5 text-left text-[0.74rem] text-ink transition-colors hover:border-forest/30 focus:border-forest focus:outline-none"
      >
        <span className={cn("truncate", !selected && "text-muted")}>
          {selected || "Pick method"}
        </span>
        <ChevronDown
          className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          style={maxHeight ? { maxHeight } : undefined}
          className={cn(
            "absolute right-0 left-0 z-50 min-w-[15rem] overflow-y-auto rounded-xl border border-line bg-white shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)]",
            placement === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          <div className="border-b border-line p-2">
            <div className="relative">
              <Search
                className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (canAdd) void addMethod();
                    else if (filtered[0]) {
                      setSelected(filtered[0]);
                      setQuery("");
                      setOpen(false);
                    }
                  }
                }}
                placeholder="Search or add a payment method…"
                aria-label="Search or add payment method"
                className="w-full rounded-lg border border-line bg-cream/50 py-1.5 pr-2 pl-8 text-[0.74rem] text-ink focus:border-forest focus:outline-none"
              />
            </div>
          </div>

          <ul role="listbox" aria-label="Payment methods" className="max-h-56 overflow-y-auto p-1">
            {filtered.map((name) => {
              const active = selected === name;
              return (
                <li key={name} className="flex items-center gap-1">
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setSelected(name);
                      setQuery("");
                      setOpen(false);
                    }}
                    className={cn(
                      "min-w-0 flex-1 truncate rounded-lg px-2.5 py-1.5 text-left text-[0.74rem] transition-colors",
                      active
                        ? "bg-forest text-cream"
                        : "text-ink hover:bg-shell/70 hover:text-forest",
                    )}
                  >
                    {name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove payment method ${name}`}
                    title="Remove payment method (past payments keep their label)"
                    disabled={busyName === name}
                    onClick={(event) => {
                      event.stopPropagation();
                      void removeMethod(name);
                    }}
                    className="shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:bg-blush/50 hover:text-clay disabled:opacity-40"
                  >
                    {busyName === name ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Trash2 className="size-3.5" aria-hidden />
                    )}
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && !canAdd && (
              <li className="px-2.5 py-3 text-[0.72rem] text-muted">No payment methods found.</li>
            )}
            {canAdd && (
              <li className="border-t border-line/70 pt-1">
                <button
                  type="button"
                  onClick={() => void addMethod()}
                  disabled={adding}
                  className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[0.74rem] font-medium text-forest transition-colors hover:bg-shell/70 disabled:opacity-50"
                >
                  {adding ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Plus className="size-3.5 text-clay" aria-hidden />
                  )}
                  Add “{term}” as new method
                </button>
              </li>
            )}
          </ul>
          {error && (
            <p role="alert" className="border-t border-line bg-blush/30 px-3 py-2 text-[0.7rem] text-clay">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
