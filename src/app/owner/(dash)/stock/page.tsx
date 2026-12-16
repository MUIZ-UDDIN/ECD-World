import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { StockList } from "@/components/owner/stock-list";
import { ExportLink } from "@/components/owner/ui";
import { formatDate } from "@/lib/owner-format";
import { getOwnerStock } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

export default async function OwnerStockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q = "", page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const data = await getOwnerStock({ q, page, pageSize: 20 });
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  const href = (target: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (target > 1) params.set("page", String(target));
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
            {q ? ` matching “${q}”` : ""} · updated by the product manager on the desktop app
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
        </label>
        <button
          type="submit"
          className="rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-forest hover:border-forest/30"
        >
          Search
        </button>
      </form>

      {data.items.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">No products found</p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">
            Try a different search.
          </p>
        </div>
      ) : (
        <StockList items={items} />
      )}

      {pages > 1 && (
        <div className="mt-5 flex items-center justify-between">
          <p className="text-[0.74rem] text-muted">
            Page {data.page} of {pages}
          </p>
          <div className="flex items-center gap-2">
            <Link
              href={href(Math.max(1, data.page - 1))}
              aria-disabled={data.page <= 1}
              className={`inline-flex items-center gap-1 rounded-full border border-line bg-white/70 px-3.5 py-1.5 text-[0.76rem] font-medium ${
                data.page <= 1
                  ? "pointer-events-none opacity-40"
                  : "text-forest hover:bg-shell"
              }`}
            >
              <ChevronLeft className="size-3.5" /> Prev
            </Link>
            <Link
              href={href(Math.min(pages, data.page + 1))}
              aria-disabled={data.page >= pages}
              className={`inline-flex items-center gap-1 rounded-full border border-line bg-white/70 px-3.5 py-1.5 text-[0.76rem] font-medium ${
                data.page >= pages
                  ? "pointer-events-none opacity-40"
                  : "text-forest hover:bg-shell"
              }`}
            >
              Next <ChevronRight className="size-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
