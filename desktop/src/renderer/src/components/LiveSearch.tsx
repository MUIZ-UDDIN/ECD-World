import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { cn } from "../lib/format";

export type LiveSearchSuggestion = {
  label: string;
  hint?: string;
  value: string;
};

/**
 * Desktop live search input. The page list filters as you type and this adds
 * a combobox dropdown that opens only once you start typing, listing only the
 * suggestions that match the typed words. Arrow keys + Enter pick a match,
 * Escape / clicking outside closes it, and the clear button resets the query.
 */
export function LiveSearch({
  value,
  onChange,
  suggestions,
  placeholder,
  ariaLabel,
  className,
  inputClassName,
}: {
  value: string;
  onChange: (value: string) => void;
  suggestions: LiveSearchSuggestion[];
  placeholder: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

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

  const matches = useMemo(() => {
    const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return suggestions
      .filter((item) => {
        const haystack = `${item.label} ${item.hint ?? ""} ${item.value}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
      .slice(0, 8);
  }, [suggestions, value]);

  const showDropdown = focused && value.trim().length > 0;

  const choose = (next: string) => {
    onChange(next);
    setFocused(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
  };

  const clear = () => {
    onChange("");
    setActiveIndex(-1);
    setFocused(true);
    inputRef.current?.focus();
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setFocused(true);
          setActiveIndex(-1);
        }}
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
              choose(matches[activeIndex].value);
            } else {
              setFocused(false);
            }
          } else if (event.key === "Escape") {
            setFocused(false);
          }
        }}
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel ?? placeholder}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        className={cn(
          "w-full rounded-xl border border-line bg-white/80 py-2.5 pr-9 pl-8 text-[0.86rem] text-ink placeholder:text-muted/50 outline-none transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10",
          inputClassName,
        )}
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-muted transition-colors hover:bg-shell hover:text-forest"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}

      {showDropdown && (
        <div
          id={listId}
          role="listbox"
          aria-label="Matching results"
          className="absolute top-full right-0 left-0 z-50 mt-1.5 min-w-60 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)]"
        >
          <p className="border-b border-line bg-shell/40 px-3.5 py-1.5 text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Matches · {matches.length}
          </p>
          {matches.length === 0 ? (
            <p className="px-3.5 py-3 text-[0.76rem] text-muted">
              No match for “{value.trim()}” — the list is still filtering as you type.
            </p>
          ) : (
            <ul className="max-h-64 overflow-y-auto py-1">
              {matches.map((item, index) => (
                <li key={`${item.value}-${item.label}-${index}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      choose(item.value);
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
                        <span className="block truncate text-[0.68rem] text-muted">
                          {item.hint}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[0.62rem] text-muted">↵</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-line bg-shell/30 px-3.5 py-1.5 text-[0.64rem] text-muted">
            Only matching results are shown — the list filters automatically as you type.
          </p>
        </div>
      )}
    </div>
  );
}
