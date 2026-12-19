"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { cn } from "@/lib/utils";

const REPORTS = [
  { type: "summary", label: "Summary report" },
  { type: "revenue", label: "Revenue by period" },
  { type: "orders", label: "Orders" },
  { type: "payments", label: "Payment methods" },
  { type: "products", label: "Top products" },
  { type: "stock", label: "Stock" },
  { type: "expenses", label: "Expenses" },
  { type: "credit", label: "Credit ledger" },
  { type: "activity", label: "Activity log" },
];

type SelectionProps = {
  key: string;
  label: string;
  from?: string;
  to?: string;
};

function localYmd(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function ExportMenu({ selection }: { selection: SelectionProps }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("summary");
  const [mode, setMode] = useState<"preset" | "custom">("preset");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [error, setError] = useState<string | null>(null);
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

  const chooseCustom = () => {
    setMode("custom");
    setError(null);
    if (!customFrom || !customTo) {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 29);
      if (selection.key === "custom" && selection.from && selection.to) {
        setCustomFrom(selection.from);
        setCustomTo(selection.to);
      } else {
        setCustomFrom(localYmd(start));
        setCustomTo(localYmd(end));
      }
    }
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams({ type });
    if (mode === "custom") {
      if (!customFrom || !customTo) {
        setError("Pick both a start and end date.");
        return;
      }
      if (customFrom > customTo) {
        setError("The start date must be before the end date.");
        return;
      }
      params.set("from", customFrom);
      params.set("to", customTo);
    } else if (selection.key === "custom" && selection.from && selection.to) {
      params.set("from", selection.from);
      params.set("to", selection.to);
    } else {
      params.set("range", selection.key);
    }
    setError(null);
    setOpen(false);
    window.location.href = `/api/owner/export?${params.toString()}`;
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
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
        <form
          onSubmit={submit}
          className="fixed top-16 right-3 left-3 z-50 rounded-2xl border border-line bg-white/95 p-4 shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)] backdrop-blur-xl sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-[19rem]"
        >
          <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Export CSV
          </p>

          <label className="mt-3 block">
            <span className="mb-1 block text-[0.7rem] font-medium text-forest">Report</span>
            <span className="relative block">
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
                className="w-full appearance-none rounded-xl border border-line bg-white/80 py-2 pr-9 pl-3 text-[0.82rem] text-ink focus:border-forest focus:outline-none"
              >
                {REPORTS.map((report) => (
                  <option key={report.type} value={report.type}>
                    {report.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-muted"
                aria-hidden
              />
            </span>
          </label>

          <div className="mt-3">
            <span className="mb-1.5 block text-[0.7rem] font-medium text-forest">
              Date range
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMode("preset");
                  setError(null);
                }}
                className={cn(
                  "rounded-xl border px-2.5 py-2 text-[0.72rem] font-medium transition-colors",
                  mode === "preset"
                    ? "border-forest bg-forest text-cream"
                    : "border-line bg-white/70 text-forest hover:border-forest/30",
                )}
              >
                Current range
              </button>
              <button
                type="button"
                onClick={chooseCustom}
                className={cn(
                  "rounded-xl border px-2.5 py-2 text-[0.72rem] font-medium transition-colors",
                  mode === "custom"
                    ? "border-forest bg-forest text-cream"
                    : "border-line bg-white/70 text-forest hover:border-forest/30",
                )}
              >
                Custom dates
              </button>
            </div>

            {mode === "preset" ? (
              <p className="mt-2 rounded-xl bg-shell/60 px-3 py-2 text-[0.72rem] text-muted">
                Using: <span className="font-medium text-forest">{selection.label}</span>
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[0.66rem] text-muted">From</span>
                  <input
                    type="date"
                    value={customFrom}
                    max={customTo || undefined}
                    onChange={(event) => {
                      setCustomFrom(event.target.value);
                      setError(null);
                    }}
                    required
                    className="w-full rounded-xl border border-line bg-white/80 px-2.5 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[0.66rem] text-muted">To</span>
                  <input
                    type="date"
                    value={customTo}
                    min={customFrom || undefined}
                    onChange={(event) => {
                      setCustomTo(event.target.value);
                      setError(null);
                    }}
                    required
                    className="w-full rounded-xl border border-line bg-white/80 px-2.5 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
                  />
                </label>
              </div>
            )}
          </div>

          {error && <p className="mt-2 text-[0.72rem] text-clay">{error}</p>}

          <button
            type="submit"
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2.5 text-[0.78rem] font-medium text-cream transition-colors hover:bg-pine"
          >
            <Download className="size-3.5" aria-hidden />
            Download CSV
          </button>
        </form>
      )}
    </div>
  );
}
