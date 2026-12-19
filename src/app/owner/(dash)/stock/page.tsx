import Link from "next/link";
import { Search } from "lucide-react";
import { OwnerPager } from "@/components/owner/pager";
import { StockList } from "@/components/owner/stock-list";
import { ExportLink } from "@/components/owner/ui";
import { formatDate, formatPrice } from "@/lib/owner-format";
import { getOwnerCategoryGroups, getOwnerStock } from "@/lib/owner-stats";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OwnerStockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; category?: string }>;
}) {
  const { q = "", page: pageParam, category = "" } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const categorySlug = category.trim();
  const [data, groups] = await Promise.all([
    getOwnerStock({ q, page, pageSize: 20, category: categorySlug }),
    getOwnerCategoryGroups(),
  ]);
  const activeCategory = data.categoryCounts.find((item) => item.slug === categorySlug);

  const href = (target: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categorySlug) params.set("category", categorySlug);
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return `/owner/stock${query ? `?${query}` : ""}`;
  };

  const chipHref = (slug: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (slug) params.set("category", slug);
    const query = params.toString();
    return `/owner/stock${query ? `?${query}` : ""}`;
  };

  const items = data.items.map((product) => ({
    slug: product.slug,
    name: product.name,
    sku: product.sku ?? "",
    price: product.price,
    costPrice: product.costPrice,
    regularPrice: product.regularPrice,
    stock: product.stock,
    onSale: product.onSale,
    inStock: product.inStock,
    featured: product.featured,
    published: product.published,
    shortDescription: product.shortDescription,
    description: product.description,
    updatedAt: formatDate(product.updatedAt),
    categories: product.categories,
    images: product.images,
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            Inventory
          </p>
          <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Stock
          </h1>
          <p className="mt-1.5 text-[0.84rem] text-muted">
            {data.total} {data.total === 1 ? "product" : "products"}
            {activeCategory ? ` in ${activeCategory.name}` : ""}
            {q ? ` matching “${q}”` : ""}
            {!activeCategory && data.categoryCounts.length > 0
              ? ` · ${data.totalProducts} in the catalogue`
              : ""}{" "}
            · updated by the product manager on the desktop app
          </p>
        </div>
        <ExportLink
          href={`/api/owner/export?type=stock${q ? `&q=${encodeURIComponent(q)}` : ""}`}
        />
      </div>

      <form action="/owner/stock" className="mt-5 flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search stock</span>
          <Search
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search by name, SKU or slug…"
            className="w-full rounded-full border border-line bg-white/70 py-2.5 pr-4 pl-10 text-[0.84rem] focus:border-forest focus:outline-none"
          />
          {categorySlug && <input type="hidden" name="category" value={categorySlug} />}
        </label>
        <button
          type="submit"
          className="rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-forest hover:border-forest/30"
        >
          Search
        </button>
      </form>

      {data.categoryCounts.length > 0 && (
        <div
          className="mt-3 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by collection"
        >
          <Link
            prefetch={false}
            href={chipHref("")}
            aria-current={!activeCategory ? "true" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.74rem] font-medium transition-colors",
              !activeCategory
                ? "border-forest bg-forest text-cream"
                : "border-line bg-white/70 text-forest hover:border-forest/30",
            )}
          >
            All
            <span
              className={cn(
                "rounded-full px-1.5 text-[0.62rem]",
                !activeCategory ? "bg-cream/20 text-cream" : "bg-shell text-muted",
              )}
            >
              {data.totalProducts}
            </span>
          </Link>
          {data.categoryCounts.map((cat) => {
            const active = activeCategory?.slug === cat.slug;
            return (
              <Link
                key={cat.slug}
                prefetch={false}
                href={chipHref(cat.slug)}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.74rem] font-medium transition-colors",
                  active
                    ? "border-forest bg-forest text-cream"
                    : "border-line bg-white/70 text-forest hover:border-forest/30",
                )}
              >
                {cat.name}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[0.62rem]",
                    active ? "bg-cream/20 text-cream" : "bg-shell text-muted",
                  )}
                >
                  {cat.count}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {groups.length > 0 && (
        <details className="group mt-4 rounded-2xl border border-line bg-white/70">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 marker:hidden sm:px-5">
            <span>
              <span className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
                Browse collections &amp; products
              </span>
              <span className="mt-0.5 block text-[0.72rem] text-muted">
                Expand to see the stock and products inside each collection
              </span>
            </span>
            <span className="text-[0.76rem] font-medium text-forest">
              <span className="group-open:hidden">Expand ＋</span>
              <span className="hidden group-open:inline">Collapse −</span>
            </span>
          </summary>
          <div className="space-y-2 border-t border-line p-3 sm:p-4">
            {groups.map((group) => {
              const open = activeCategory?.slug === group.slug;
              return (
                <details
                  key={group.slug}
                  open={open}
                  className="group/col rounded-xl border border-line bg-cream/40"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5 marker:hidden">
                    <span className="flex items-center gap-2 text-[0.82rem] font-medium text-forest">
                      {group.name}
                      <span className="rounded-full bg-shell px-2 py-0.5 text-[0.64rem] text-muted">
                        {group.count}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-[0.7rem] text-muted">
                      <span className="hidden group-open/col:inline">{group.count} products</span>
                      <span className="text-forest">
                        <span className="group-open/col:hidden">Show ＋</span>
                        <span className="hidden group-open/col:inline">Hide −</span>
                      </span>
                    </span>
                  </summary>
                  <div className="border-t border-line px-3.5 py-3">
                    {group.products.length === 0 ? (
                      <p className="text-[0.76rem] text-muted">No products in this collection yet.</p>
                    ) : (
                      <>
                        <ul className="grid gap-2 sm:grid-cols-2">
                          {group.products.map((product) => (
                            <li
                              key={product.slug}
                              className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white/70 px-3 py-2"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[0.78rem] font-medium text-ink">
                                  {product.name}
                                </p>
                                <p className="truncate text-[0.64rem] text-muted">
                                  {product.sku ? `${product.sku} · ` : ""}
                                  {product.price === null ? "On request" : formatPrice(product.price)}
                                  {!product.published ? " · Draft" : ""}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  "shrink-0 rounded-full border px-2 py-0.5 text-[0.62rem] font-medium whitespace-nowrap",
                                  !product.inStock
                                    ? "border-clay/30 bg-blush/40 text-clay"
                                    : product.stock !== null && product.stock <= 5
                                      ? "border-clay/25 bg-cream text-clay"
                                      : "border-moss/30 bg-moss/10 text-pine",
                                )}
                              >
                                {!product.inStock
                                  ? "Out"
                                  : product.stock === null
                                    ? "Untracked"
                                    : `${product.stock} left`}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <Link
                          prefetch={false}
                          href={chipHref(group.slug)}
                          className="mt-2 inline-flex text-[0.72rem] font-medium text-forest hover:text-clay"
                        >
                          Open {group.name} in stock list →
                        </Link>
                      </>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </details>
      )}

      {data.items.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">No products found</p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">
            Try a different search{activeCategory ? " or collection" : ""}.
          </p>
        </div>
      ) : (
        <StockList items={items} />
      )}

      <OwnerPager
        page={data.page}
        pages={Math.max(1, Math.ceil(data.total / data.pageSize))}
        total={data.total}
        pageSize={data.pageSize}
        href={href}
      />
    </div>
  );
}
