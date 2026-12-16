import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { ExportLink } from "@/components/owner/ui";
import { formatPrice } from "@/lib/owner-format";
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
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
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
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">Try a different search.</p>
        </div>
      ) : (
        <ul className="mt-5 space-y-2.5">
          {data.items.map((product) => {
            const low = product.inStock && product.stock !== null && product.stock <= 5;
            return (
              <li
                key={product.slug}
                className="flex items-center gap-3 rounded-2xl border border-line bg-white/70 p-3 sm:p-4"
              >
                <div className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-line bg-white">
                  {product.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.images[0].url}
                      alt=""
                      className="size-full object-contain p-0.5"
                    />
                  ) : null}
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
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium whitespace-nowrap ${
                    !product.inStock
                      ? "border-clay/30 bg-blush/40 text-clay"
                      : low
                        ? "border-clay/25 bg-cream text-clay"
                        : "border-moss/30 bg-moss/10 text-pine"
                  }`}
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
              </li>
            );
          })}
        </ul>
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
                data.page <= 1 ? "pointer-events-none opacity-40" : "text-forest hover:bg-shell"
              }`}
            >
              <ChevronLeft className="size-3.5" /> Prev
            </Link>
            <Link
              href={href(Math.min(pages, data.page + 1))}
              aria-disabled={data.page >= pages}
              className={`inline-flex items-center gap-1 rounded-full border border-line bg-white/70 px-3.5 py-1.5 text-[0.76rem] font-medium ${
                data.page >= pages ? "pointer-events-none opacity-40" : "text-forest hover:bg-shell"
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
