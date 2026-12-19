import { Search } from "lucide-react";
import { StockList, type StockProduct } from "@/components/owner/stock-list";
import { ExportLink } from "@/components/owner/ui";
import { formatDate } from "@/lib/owner-format";
import { getOwnerCategoryGroups } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

export default async function OwnerStockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const term = q.trim();
  const data = await getOwnerCategoryGroups({ q: term });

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
          <p className="mt-1.5 max-w-2xl text-[0.84rem] text-muted">
            {data.totalProducts} products in {data.groups.length} collections
            {term ? ` · ${data.matchedProducts} matching “${term}”` : ""} · click any product for
            full details and stock history info
          </p>
        </div>
        <ExportLink
          href={`/api/owner/export?type=stock${term ? `&q=${encodeURIComponent(term)}` : ""}`}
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
            placeholder="Search products by name, SKU or slug…"
            className="w-full rounded-full border border-line bg-white/70 py-2.5 pr-4 pl-10 text-[0.84rem] focus:border-forest focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-forest hover:border-forest/30"
        >
          Search
        </button>
        {term && (
          <a
            href="/owner/stock"
            className="inline-flex items-center rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-muted hover:border-forest/30 hover:text-forest"
          >
            Clear
          </a>
        )}
      </form>

      <div className="mt-5 rounded-2xl border border-line bg-white/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div>
            <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Browse collections &amp; products
            </p>
            <p className="mt-0.5 text-[0.72rem] text-muted">
              Expand a collection to see its products and stock — click a product for the full
              details popup.
            </p>
          </div>
          <span className="rounded-full bg-shell px-2.5 py-1 text-[0.68rem] text-muted">
            {data.groups.length} collections
          </span>
        </div>

        {data.groups.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-xl text-forest">
              {term ? "No products match that search" : "No products yet"}
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">
              {term ? "Try a different name, SKU or slug." : "Products synced from the desktop app appear here."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {data.groups.map((group) => {
              const items: StockProduct[] = group.products.map((product) => ({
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
                <details
                  key={group.slug}
                  open={Boolean(term)}
                  className="group/col"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 transition-colors marker:hidden hover:bg-shell/30 sm:px-5">
                    <span className="flex min-w-0 items-center gap-2 text-[0.86rem] font-medium text-forest">
                      <span className="truncate">{group.name}</span>
                      <span className="rounded-full border border-line bg-cream px-2 py-0.5 text-[0.64rem] font-normal text-muted">
                        {group.count} {group.count === 1 ? "product" : "products"}
                      </span>
                    </span>
                    <span className="shrink-0 text-[0.74rem] font-medium text-forest">
                      <span className="group-open/col:hidden">Expand ＋</span>
                      <span className="hidden group-open/col:inline">Collapse −</span>
                    </span>
                  </summary>
                  <div className="border-t border-line bg-cream/35 px-3 py-1 sm:px-4">
                    <StockList items={items} />
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
