import Link from "next/link";
import { Search } from "lucide-react";
import { OwnerPager } from "@/components/owner/pager";
import { StockList } from "@/components/owner/stock-list";
import { ExportLink } from "@/components/owner/ui";
import { formatDate } from "@/lib/owner-format";
import { getOwnerStock } from "@/lib/owner-stats";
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
  const data = await getOwnerStock({ q, page, pageSize: 20, category: categorySlug });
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
