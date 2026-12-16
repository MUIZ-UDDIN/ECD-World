"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Package,
  X,
} from "lucide-react";
import { formatPrice } from "@/lib/owner-format";
import { cn } from "@/lib/utils";

export type StockProduct = {
  slug: string;
  name: string;
  sku: string;
  price: number | null;
  costPrice: number | null;
  regularPrice: number | null;
  stock: number | null;
  onSale: boolean;
  inStock: boolean;
  featured: boolean;
  published: boolean;
  shortDescription: string;
  description: string;
  updatedAt: string;
  categories: { slug: string; name: string }[];
  images: { url: string; alt: string | null }[];
};

function plain(text?: string | null) {
  return (text ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function StockList({ items }: { items: StockProduct[] }) {
  const [selected, setSelected] = useState<StockProduct | null>(null);
  const [imageIndex, setImageIndex] = useState(0);

  useEffect(() => {
    if (!selected) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [selected]);

  const open = (product: StockProduct) => {
    setImageIndex(0);
    setSelected(product);
  };

  const shortText = selected ? plain(selected.shortDescription) : "";
  const descText = selected ? plain(selected.description) : "";
  const normalize = (text: string) => text.replace(/\s+/g, " ");
  const sameText = Boolean(
    shortText && descText && normalize(shortText) === normalize(descText),
  );

  return (
    <>
      <ul className="mt-5 space-y-2.5">
        {items.map((product) => {
          const low = product.inStock && product.stock !== null && product.stock <= 5;
          return (
            <li key={product.slug}>
              <button
                type="button"
                onClick={() => open(product)}
                aria-label={`View details for ${product.name}`}
                className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-line bg-white/70 p-3 text-left transition-colors hover:border-forest/25 hover:bg-white sm:p-4"
              >
                <div className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-line bg-white">
                  {product.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.images[0].url}
                      alt=""
                      className="size-full object-contain p-0.5"
                    />
                  ) : (
                    <Package className="absolute inset-0 m-auto size-5 text-muted/40" aria-hidden />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.84rem] font-medium text-ink">{product.name}</p>
                  <p className="truncate text-[0.68rem] text-muted">
                    {product.sku ? `${product.sku} · ` : ""}
                    {product.price === null ? "Price on request" : formatPrice(product.price)}
                    {" · "}cost {product.costPrice === null ? "—" : formatPrice(product.costPrice)}
                  </p>
                </div>

                <span
                  className={cn(
                    "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium whitespace-nowrap",
                    !product.inStock
                      ? "border-clay/30 bg-blush/40 text-clay"
                      : low
                        ? "border-clay/25 bg-cream text-clay"
                        : "border-moss/30 bg-moss/10 text-pine",
                  )}
                >
                  {!product.inStock
                    ? "Out of stock"
                    : product.stock === null
                      ? "In stock"
                      : `${product.stock} left`}
                </span>

                {!product.published && (
                  <span className="hidden shrink-0 rounded-full border border-line bg-shell px-2 py-0.5 text-[0.64rem] text-muted sm:inline">
                    Draft
                  </span>
                )}
                <ChevronRight className="size-4 shrink-0 text-muted/60" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>

      {selected && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-3 backdrop-blur-[2px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`${selected.name} details`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-cream shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-clay uppercase">
                  Product details
                </p>
                <h2 className="mt-0.5 font-display text-xl leading-tight break-words text-forest sm:text-2xl">
                  {selected.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close product details"
                className="shrink-0 cursor-pointer rounded-full border border-line bg-white/70 p-2 text-muted transition-colors hover:border-forest/30 hover:text-forest"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
              <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
                <div>
                  <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                    {selected.images[imageIndex]?.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selected.images[imageIndex].url}
                        alt={selected.images[imageIndex].alt || selected.name}
                        className="size-full object-contain p-3"
                      />
                    ) : (
                      <Package className="size-10 text-muted/40" aria-hidden />
                    )}
                  </div>
                  {selected.images.length > 1 && (
                    <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                      {selected.images.map((image, index) => (
                        <button
                          key={`${image.url}-${index}`}
                          type="button"
                          onClick={() => setImageIndex(index)}
                          aria-label={`Show image ${index + 1}`}
                          className={cn(
                            "size-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border bg-white p-0.5 transition-colors",
                            index === imageIndex
                              ? "border-forest"
                              : "border-line hover:border-forest/40",
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={image.url} alt="" className="size-full object-contain" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium",
                        !selected.inStock
                          ? "border-clay/30 bg-blush/40 text-clay"
                          : selected.stock !== null && selected.stock <= 5
                            ? "border-clay/25 bg-cream text-clay"
                            : "border-moss/30 bg-moss/10 text-pine",
                      )}
                    >
                      {!selected.inStock
                        ? "Out of stock"
                        : selected.stock === null
                          ? "In stock (not tracked)"
                          : `${selected.stock} in stock`}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium",
                        selected.published
                          ? "border-moss/30 bg-moss/10 text-pine"
                          : "border-line bg-shell text-muted",
                      )}
                    >
                      {selected.published ? "Published" : "Draft"}
                    </span>
                    {selected.featured && (
                      <span className="inline-flex items-center rounded-full border border-clay/20 bg-clay/10 px-2.5 py-0.5 text-[0.66rem] font-medium text-clay">
                        Featured
                      </span>
                    )}
                    {selected.onSale && (
                      <span className="inline-flex items-center rounded-full border border-clay/20 bg-clay/10 px-2.5 py-0.5 text-[0.66rem] font-medium text-clay">
                        On sale
                      </span>
                    )}
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-[0.82rem]">
                    <div className="min-w-0">
                      <dt className="text-[0.6rem] tracking-[0.1em] text-muted uppercase">Price</dt>
                      <dd className="mt-0.5 font-medium text-forest">
                        {selected.price === null ? "On request" : formatPrice(selected.price)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.6rem] tracking-[0.1em] text-muted uppercase">
                        Cost price
                      </dt>
                      <dd className="mt-0.5 text-ink">
                        {selected.costPrice === null ? "Not set" : formatPrice(selected.costPrice)}
                      </dd>
                    </div>
                    {selected.regularPrice !== null && (
                      <div className="min-w-0">
                        <dt className="text-[0.6rem] tracking-[0.1em] text-muted uppercase">
                          Regular price
                        </dt>
                        <dd className="mt-0.5 text-ink">{formatPrice(selected.regularPrice)}</dd>
                      </div>
                    )}
                    <div className="min-w-0">
                      <dt className="text-[0.6rem] tracking-[0.1em] text-muted uppercase">SKU</dt>
                      <dd className="mt-0.5 break-words text-ink">{selected.sku || "—"}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.6rem] tracking-[0.1em] text-muted uppercase">Slug</dt>
                      <dd className="mt-0.5 text-ink [overflow-wrap:anywhere] break-words">
                        {selected.slug}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.6rem] tracking-[0.1em] text-muted uppercase">
                        Last updated
                      </dt>
                      <dd className="mt-0.5 text-ink">{selected.updatedAt}</dd>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <dt className="text-[0.6rem] tracking-[0.1em] text-muted uppercase">
                        Collections
                      </dt>
                      <dd className="mt-1 flex flex-wrap gap-1.5">
                        {selected.categories.length === 0 ? (
                          <span className="text-muted">—</span>
                        ) : (
                          selected.categories.map((category) => (
                            <span
                              key={category.slug}
                              className="rounded-full border border-line bg-white/70 px-2.5 py-0.5 text-[0.68rem] text-forest"
                            >
                              {category.name}
                            </span>
                          ))
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {(shortText || descText) && (
                <div className="mt-5 border-t border-line pt-4">
                  {shortText && !sameText && (
                    <p className="text-[0.86rem] leading-relaxed text-muted">{shortText}</p>
                  )}
                  {descText && (
                    <div className={shortText && !sameText ? "mt-4" : ""}>
                      <p className="text-[0.6rem] font-semibold tracking-[0.14em] text-muted uppercase">
                        Description
                      </p>
                      <p className="mt-1.5 text-[0.86rem] leading-relaxed whitespace-pre-line text-ink">
                        {descText}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-cream px-5 py-4">
              {selected.published && (
                <a
                  href={`/product/${selected.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/70 px-4 py-2 text-[0.78rem] font-medium text-forest transition-colors hover:border-forest/30"
                >
                  View on website
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </a>
              )}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="cursor-pointer rounded-full bg-forest px-5 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-pine"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
