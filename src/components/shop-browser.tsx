"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { featuredRank, priceLabel, type Category, type Product } from "@/lib/catalog";
import { categoryCopy } from "@/lib/site";
import { cn } from "@/lib/utils";

type SortKey = "featured" | "name" | "price-asc" | "price-desc";

const sortLabels: Record<SortKey, string> = {
  featured: "Featured",
  name: "Name A–Z",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
};

type ShopBrowserProps = {
  items: Product[];
  categories: Category[];
  fixedCategory?: string;
  initialQuery?: string;
};

export function ShopBrowser({
  items,
  categories,
  fixedCategory,
  initialQuery = "",
}: ShopBrowserProps) {
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("featured");
  const [pricedOnly, setPricedOnly] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const searchRootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!searchFocused) return;
    const onDown = (event: MouseEvent) => {
      if (searchRootRef.current && !searchRootRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [searchFocused]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();

    const filtered = items.filter((product) => {
      if (activeCategory !== "all" && !product.categories.some((c) => c.slug === activeCategory)) {
        return false;
      }
      if (pricedOnly && product.price === null) return false;
      if (term) {
        const haystack = [product.name, product.sku ?? "", ...product.categories.map((c) => c.name)]
          .join(" ")
          .toLowerCase();
        if (!term.split(/\s+/).every((word) => haystack.includes(word))) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    switch (sort) {
      case "name":
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "price-asc":
        sorted.sort((a, b) => {
          if (a.price === null) return 1;
          if (b.price === null) return -1;
          return a.price - b.price;
        });
        break;
      case "price-desc":
        sorted.sort((a, b) => {
          if (a.price === null) return 1;
          if (b.price === null) return -1;
          return b.price - a.price;
        });
        break;
      default:
        sorted.sort(
          (a, b) => featuredRank(a.slug) - featuredRank(b.slug) || a.name.localeCompare(b.name),
        );
    }
    return sorted;
  }, [items, activeCategory, pricedOnly, query, sort]);

  const hasFilters = activeCategory !== "all" || pricedOnly || query.trim().length > 0;

  // Suggestion dropdown: opens only while typing and lists only matching products.
  const searchMatches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return items
      .map((product) => ({
        label: product.name,
        hint: [
          product.categories.map((category) => category.name).join(", ") || "Product",
          priceLabel(product),
          product.sku,
        ]
          .filter(Boolean)
          .join(" · "),
        value: product.name,
      }))
      .filter((item) => {
        const haystack = `${item.label} ${item.hint} ${item.value}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
      .slice(0, 6);
  }, [items, query]);
  const showSearchMatches = searchFocused && query.trim().length > 0;

  const chooseSearchMatch = (value: string) => {
    setQuery(value);
    setSearchFocused(false);
    setActiveSuggestion(-1);
    searchInputRef.current?.blur();
  };

  const reset = () => {
    setActiveCategory("all");
    setPricedOnly(false);
    setQuery("");
  };

  return (
    <div>
      <div className="sticky top-16 z-30 -mx-1 border-b border-line bg-cream/92 backdrop-blur-xl md:top-20">
        <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
          {!fixedCategory && (
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5 sm:flex-1">
              <FilterPill active={activeCategory === "all"} onClick={() => setActiveCategory("all")}>
                All
              </FilterPill>
              {categories
                .filter((category) => category.slug !== "ecd-materials")
                .map((category) => (
                <FilterPill
                  key={category.slug}
                  active={activeCategory === category.slug}
                  onClick={() => setActiveCategory(category.slug)}
                >
                  {categoryCopy[category.slug]?.title ?? category.name}
                  <span className="ml-1.5 text-[0.62rem] opacity-60">{category.count}</span>
                </FilterPill>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 sm:shrink-0">
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            className={cn(
              "inline-flex shrink-0 items-center justify-center gap-2 rounded-full border px-4 py-2 text-[0.78rem] font-medium transition-colors sm:justify-start",
              pricedOnly
                ? "border-forest bg-forest text-cream"
                : "border-line bg-white/60 text-forest hover:border-forest/30",
            )}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden />
            <span>Filters</span>
            {hasFilters && <span className="size-1.5 rounded-full bg-clay" aria-hidden />}
          </button>

          <label className="relative flex-1 sm:flex-none">
            <span className="sr-only">Sort products</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="w-full appearance-none rounded-full border border-line bg-white/60 py-2 pr-8 pl-4 text-[0.78rem] font-medium text-forest transition-colors hover:border-forest/30 focus:outline-none"
            >
              {(Object.keys(sortLabels) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {sortLabels[key]}
                </option>
              ))}
            </select>
            <span
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.6rem] text-muted"
              aria-hidden
            >
              ▾
            </span>
          </label>
          </div>
        </div>

        {filtersOpen && (
          <div className="flex flex-wrap items-center gap-3 border-t border-line/70 py-3">
            <label className="flex cursor-pointer items-center gap-2 text-[0.8rem] text-forest">
              <input
                type="checkbox"
                checked={pricedOnly}
                onChange={(event) => setPricedOnly(event.target.checked)}
                className="size-4 accent-forest"
              />
              Priced items only
            </label>

            <div ref={searchRootRef} className="relative min-w-48 flex-1">
              <label className="relative flex items-center gap-2 rounded-full border border-line bg-white/60 px-4 py-1.5">
                <span className="sr-only">Search this collection</span>
                <Search className="size-3.5 shrink-0 text-muted" aria-hidden />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setSearchFocused(true);
                    setActiveSuggestion(-1);
                  }}
                  onFocus={() => setSearchFocused(true)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      setActiveSuggestion((index) => Math.min(searchMatches.length - 1, index + 1));
                    } else if (event.key === "ArrowUp") {
                      event.preventDefault();
                      setActiveSuggestion((index) => Math.max(-1, index - 1));
                    } else if (event.key === "Enter") {
                      event.preventDefault();
                      if (activeSuggestion >= 0 && searchMatches[activeSuggestion]) {
                        chooseSearchMatch(searchMatches[activeSuggestion].value);
                      } else if (query.trim()) {
                        setSearchFocused(false);
                      }
                    } else if (event.key === "Escape") {
                      setSearchFocused(false);
                    }
                  }}
                  role="combobox"
                  aria-expanded={showSearchMatches}
                  aria-controls="shop-live-search-list"
                  aria-autocomplete="list"
                  autoComplete="off"
                  placeholder="Search this collection…"
                  className="w-full bg-transparent py-1 text-[0.8rem] text-ink placeholder:text-muted/60 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setSearchFocused(true);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="text-muted hover:text-clay"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                )}
              </label>

              {showSearchMatches && (
                <div
                  id="shop-live-search-list"
                  role="listbox"
                  aria-label="Matching products"
                  className="absolute top-full right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)]"
                >
                  <p className="border-b border-line bg-shell/40 px-3.5 py-1.5 text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
                    Matches · {searchMatches.length}
                  </p>
                  {searchMatches.length === 0 ? (
                    <p className="px-3.5 py-3 text-[0.78rem] text-muted">
                      No match for “{query.trim()}” — the list is still filtering as you type.
                    </p>
                  ) : (
                    <ul className="max-h-72 overflow-y-auto py-1">
                      {searchMatches.map((item, index) => (
                        <li key={`${item.value}-${index}`}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={index === activeSuggestion}
                            onMouseDown={(event) => {
                              event.preventDefault();
                              chooseSearchMatch(item.value);
                            }}
                            onMouseEnter={() => setActiveSuggestion(index)}
                            className={cn(
                              "flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors",
                              index === activeSuggestion ? "bg-shell/70" : "hover:bg-shell/50",
                            )}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-[0.8rem] font-medium text-ink">
                                {item.label}
                              </span>
                              <span className="block truncate text-[0.68rem] text-muted">
                                {item.hint}
                              </span>
                            </span>
                            <span className="shrink-0 text-[0.62rem] text-muted">↵</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="border-t border-line bg-shell/30 px-3.5 py-1.5 text-[0.64rem] text-muted">
                    Only matching products are shown — results filter automatically as you type.
                  </p>
                </div>
              )}
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-[0.78rem] text-clay hover:underline"
              >
                <Check className="size-3.5" aria-hidden />
                Clear all
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-6 flex items-baseline justify-between gap-4">
        <p className="text-[0.75rem] tracking-[0.12em] text-muted uppercase">
          {visible.length} {visible.length === 1 ? "material" : "materials"}
          {hasFilters ? ` of ${items.length}` : ""}
        </p>
        <p className="hidden text-[0.72rem] text-muted/80 sm:block">
          Prices in PKR · Made-to-order items quoted per set
        </p>
      </div>

      {visible.length > 0 ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
          {visible.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-3xl border border-dashed border-line bg-shell/40 px-6 py-16 text-center">
          <p className="font-display text-2xl text-forest">No materials match that</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
            Try a broader filter — or message us, we may be able to make it.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 rounded-full bg-forest px-5 py-2.5 text-sm font-medium text-cream hover:bg-pine"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-4 py-2 text-[0.78rem] font-medium whitespace-nowrap transition-colors",
        active
          ? "border-forest bg-forest text-cream"
          : "border-line bg-white/60 text-forest hover:border-forest/30",
      )}
    >
      {children}
    </button>
  );
}
