"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDropdownPlacement } from "@/components/owner/use-dropdown-placement";

export type LiveSearchSuggestion = {
  label: string;
  hint?: string;
  value: string;
};

/**
 * Owner dashboard live search: typing filters the page automatically after a
 * short debounce (no Search button needed) and shows close/recommended matches
 * in a dropdown. Clicking/Enter on a suggestion applies it immediately.
 */
export function OwnerLiveSearch({
  basePath,
  initialQuery,
  placeholder,
  suggestions,
  params = {},
}: {
  basePath: string;
  initialQuery: string;
  placeholder: string;
  suggestions: LiveSearchSuggestion[];
  params?: Record<string, string>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);

  const paramsKey = JSON.stringify(params);
  const paramsRef = useRef(params);
  const sentRef = useRef<Set<string>>(new Set());
  paramsRef.current = params;

  useEffect(() => {
    const clean = initialQuery.trim();
    // Ignore echoes of our own live-filter navigations (even stale ones that
    // arrive after the user kept typing); only external URL changes (back /
    // forward / links) update the input.
    if (sentRef.current.has(clean)) {
      sentRef.current.delete(clean);
      return;
    }
    sentRef.current.clear();
    setValue(initialQuery);
  }, [initialQuery]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!focused) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [focused]);

  const navigateTo = (raw: string) => {
    const clean = raw.trim();
    const query = new URLSearchParams(paramsRef.current);
    if (clean) query.set("q", clean);
    else query.delete("q");
    query.delete("page");
    const qs = query.toString();
    const target = `${basePath}${qs ? `?${qs}` : ""}`;
    if (`${window.location.pathname}${window.location.search}` === target) return;
    sentRef.current.add(clean);
    startTransition(() => {
      router.replace(target, { scroll: false });
    });
  };

  const scheduleNavigate = (next: string) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      navigateTo(next);
    }, 260);
  };

  const changeValue = (next: string) => {
    setValue(next);
    setActiveIndex(-1);
    setFocused(true);
    scheduleNavigate(next);
    setFocused(true);
  };

  const chooseSuggestion = (suggestion: LiveSearchSuggestion) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setValue(suggestion.value);
    setFocused(false);
    setActiveIndex(-1);
    navigateTo(suggestion.value);
    inputRef.current?.blur();
  };

  const clear = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setValue("");
    setActiveIndex(-1);
    setFocused(true);
    navigateTo("");
    inputRef.current?.focus();
  };

  const matches = useMemo(() => {
    const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const searched = suggestions
      .filter((item) => {
        if (words.length === 0) return true;
        const haystack = `${item.label} ${item.hint ?? ""} ${item.value}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
      .slice(0, 8);
    return searched;
  }, [suggestions, value]);

  // Avoid linter warning for unused dependency key (params changes remount UI via server props).
  void paramsKey;

  // Dropdown opens only once the user starts typing, and lists only matches.
  const showDropdown = focused && value.trim().length > 0;
  const hasQuery = value.trim().length > 0;
  const { rootRef, panelRef, placement, maxHeight } = useDropdownPlacement(showDropdown);

  return (
    <div ref={rootRef} className="relative flex-1">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          ref={inputRef}
          name="q"
          value={value}
          onChange={(event) => changeValue(event.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setFocused(true);
              setActiveIndex((index) => Math.min(matches.length - 1, index + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(-1, index - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (activeIndex >= 0 && matches[activeIndex]) {
                chooseSuggestion(matches[activeIndex]);
              } else {
                if (timerRef.current) window.clearTimeout(timerRef.current);
                navigateTo(value);
                setFocused(false);
              }
            } else if (event.key === "Escape") {
              setFocused(false);
            }
          }}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls="owner-live-search-list"
          aria-autocomplete="list"
          aria-label={placeholder}
          placeholder={placeholder}
          autoComplete="off"
          className={cn(
            "w-full rounded-full border border-line bg-white/70 py-2.5 pr-16 pl-10 text-[0.84rem] text-ink transition-colors focus:border-forest focus:outline-none",
            pending && "pr-20",
          )}
        />
        <span className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1">
          {pending && <Loader2 className="size-4 animate-spin text-muted" aria-label="Filtering" />}
          {hasQuery && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="rounded-full p-1.5 text-muted transition-colors hover:bg-shell hover:text-forest"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </span>
      </div>

      {showDropdown && (
        <div
          ref={panelRef}
          id="owner-live-search-list"
          role="listbox"
          style={maxHeight ? { maxHeight } : undefined}
          className={cn(
            "absolute right-0 left-0 z-50 overflow-y-auto rounded-2xl border border-line bg-white shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)]",
            placement === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          <p className="border-b border-line bg-shell/40 px-3.5 py-1.5 text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Matches · {matches.length}
          </p>
          {matches.length === 0 ? (
            <p className="px-3.5 py-3 text-[0.78rem] text-muted">
              No match for “{value.trim()}” — the page is still filtering as you type.
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto py-1">
              {matches.map((item, index) => (
                <li key={`${item.value}-${item.label}-${index}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      chooseSuggestion(item);
                    }}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors",
                      index === activeIndex ? "bg-shell/70" : "hover:bg-shell/50",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[0.8rem] font-medium text-ink">
                        {item.label}
                      </span>
                      {item.hint && (
                        <span className="block truncate text-[0.68rem] text-muted">{item.hint}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[0.62rem] text-muted">↵</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-line bg-shell/30 px-3.5 py-1.5 text-[0.64rem] text-muted">
            Only matching results are shown — the page filters automatically as you type.
          </p>
        </div>
      )}
    </div>
  );
}
