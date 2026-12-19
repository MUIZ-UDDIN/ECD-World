import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { cn } from "../lib/format";

/**
 * Expense category picker for the Add expense form: searchable dropdown that
 * combines choosing a category with managing the list (trash icon on every
 * category, inline “Add … as new category” when the typed name is new).
 */
export function ExpenseCategoryPicker({
  categories,
  value,
  onChange,
  counts,
  onAdded,
  onRemoved,
}: {
  categories: string[];
  value: string;
  onChange: (category: string) => void;
  counts?: Map<string, number>;
  onAdded?: (name: string) => void;
  onRemoved?: (name: string) => void;
}) {
  const [items, setItems] = useState<string[]>(categories);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busyName, setBusyName] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  const onAddedRef = useRef(onAdded);
  const onRemovedRef = useRef(onRemoved);
  onChangeRef.current = onChange;
  onAddedRef.current = onAdded;
  onRemovedRef.current = onRemoved;

  useEffect(() => {
    setItems(categories);
  }, [categories]);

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

  const addCategory = async () => {
    if (!canAdd || adding) return;
    setAdding(true);
    setError(null);
    try {
      const result = await window.ecd.expenses.addCategory(term);
      if (!result.ok || !result.data) {
        setError(result.error ?? "Could not add the category.");
        return;
      }
      const created = result.data;
      setItems((current) =>
        current.some((item) => item.toLowerCase() === created.toLowerCase())
          ? current
          : [...current, created],
      );
      onChangeRef.current(created);
      setQuery("");
      setOpen(false);
      onAddedRef.current?.(created);
    } finally {
      setAdding(false);
    }
  };

  const removeCategory = async (name: string) => {
    if (busyName) return;
    setBusyName(name);
    setError(null);
    try {
      const result = await window.ecd.expenses.removeCategory(name);
      if (!result.ok) {
        setError(result.error ?? "Could not remove the category.");
        return;
      }
      const next = items.filter((item) => item !== name);
      setItems(next);
      if (value === name) onChangeRef.current(next[0] ?? "");
      onRemovedRef.current?.(name);
    } finally {
      setBusyName(null);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((current) => !current);
          setError(null);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Expense category"
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-left text-[0.86rem] text-ink outline-none transition-colors hover:border-forest/30 focus:border-forest focus:ring-2 focus:ring-forest/10"
      >
        <span className={cn("truncate", !value && "text-muted")}>
          {value || "Pick category"}
        </span>
        <ChevronDown
          className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open && (
        <div className="absolute top-full left-0 z-50 mt-1.5 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)]">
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
                    if (canAdd) void addCategory();
                    else if (filtered[0]) {
                      onChangeRef.current(filtered[0]);
                      setQuery("");
                      setOpen(false);
                    }
                  }
                }}
                placeholder="Search or add a category…"
                aria-label="Search or add expense category"
                className="w-full rounded-lg border border-line bg-cream/50 py-1.5 pr-2 pl-8 text-[0.76rem] text-ink outline-none focus:border-forest"
              />
            </div>
          </div>

          <ul role="listbox" aria-label="Expense categories" className="max-h-56 overflow-y-auto p-1">
            {filtered.map((name) => {
              const active = value.toLowerCase() === name.toLowerCase();
              return (
                <li key={name} className="flex items-center gap-1">
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChangeRef.current(name);
                      setQuery("");
                      setOpen(false);
                    }}
                    className={cn(
                      "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.78rem] transition-colors",
                      active
                        ? "bg-forest text-cream"
                        : "text-ink hover:bg-shell/70 hover:text-forest",
                    )}
                  >
                    <span className="truncate">{name}</span>
                    <span
                      className={cn(
                        "shrink-0 text-[0.64rem]",
                        active ? "text-cream/75" : "text-muted",
                      )}
                    >
                      {counts?.get(name) ?? 0}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove category ${name}`}
                    title="Remove category (past expenses keep their label)"
                    disabled={busyName === name}
                    onClick={(event) => {
                      event.stopPropagation();
                      void removeCategory(name);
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
              <li className="px-2.5 py-3 text-[0.74rem] text-muted">No categories found.</li>
            )}
            {canAdd && (
              <li className="border-t border-line/70 pt-1">
                <button
                  type="button"
                  onClick={() => void addCategory()}
                  disabled={adding}
                  className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[0.78rem] font-medium text-forest transition-colors hover:bg-shell/70 disabled:opacity-50"
                >
                  {adding ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Plus className="size-3.5 text-clay" aria-hidden />
                  )}
                  Add “{term}” as new category
                </button>
              </li>
            )}
          </ul>
          {error && (
            <p role="alert" className="border-t border-line bg-blush/30 px-3 py-2 text-[0.72rem] text-clay">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
