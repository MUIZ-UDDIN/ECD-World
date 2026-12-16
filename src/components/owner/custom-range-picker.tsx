"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function CustomRangePicker({
  from,
  to,
  active,
}: {
  from?: string;
  to?: string;
  active: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fromValue, setFromValue] = useState(from ?? "");
  const [toValue, setToValue] = useState(to ?? "");
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFromValue(from ?? "");
    setToValue(to ?? "");
  }, [from, to]);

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

  const apply = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fromValue || !toValue) {
      setError("Pick both a start and end date.");
      return;
    }
    if (fromValue > toValue) {
      setError("The start date must be before the end date.");
      return;
    }
    setError(null);
    setOpen(false);
    router.push(`/owner?from=${fromValue}&to=${toValue}`);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen((value) => !value);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[0.76rem] font-medium transition-colors",
          active
            ? "border-forest bg-forest text-cream"
            : "border-line bg-white/70 text-forest hover:border-forest/30",
        )}
      >
        <CalendarDays className="size-3.5" aria-hidden />
        Custom
        <ChevronDown
          className={cn(
            "size-3.5 transition-transform",
            active ? "text-cream/80" : "text-muted",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open && (
        <form
          onSubmit={apply}
          className="fixed top-16 right-3 left-3 z-50 rounded-2xl border border-line bg-white/95 p-4 shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)] backdrop-blur-xl sm:absolute sm:top-full sm:right-auto sm:left-0 sm:mt-2 sm:w-80"
        >
          <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Custom date range
          </p>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-muted">
            Choose a start and end date to filter the whole dashboard.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">From</span>
              <input
                type="date"
                value={fromValue}
                max={toValue || undefined}
                onChange={(event) => {
                  setFromValue(event.target.value);
                  setError(null);
                }}
                required
                className="w-full rounded-xl border border-line bg-white/80 px-3 py-2 text-[0.8rem] text-ink focus:border-forest focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">To</span>
              <input
                type="date"
                value={toValue}
                min={fromValue || undefined}
                onChange={(event) => {
                  setToValue(event.target.value);
                  setError(null);
                }}
                required
                className="w-full rounded-xl border border-line bg-white/80 px-3 py-2 text-[0.8rem] text-ink focus:border-forest focus:outline-none"
              />
            </label>
          </div>
          {error && <p className="mt-2 text-[0.72rem] text-clay">{error}</p>}
          <button
            type="submit"
            className="mt-3 w-full rounded-full bg-forest px-4 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-pine"
          >
            Apply range
          </button>
        </form>
      )}
    </div>
  );
}
