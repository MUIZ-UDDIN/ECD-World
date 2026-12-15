import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Search } from "lucide-react";
import type { Category, LocalProduct, ProductsPage } from "../../../shared/types";
import { ProductModal } from "../components/ProductModal";
import { Button, Card, Input, PageHeader } from "../components/ui";
import { cn, formatPrice, imageUrl } from "../lib/format";

const PAGE_SIZE = 12;

export default function Products({
  mode,
  showCost,
  serverUrl,
  refreshKey,
  onChanged,
  onToast,
  onSync,
}: {
  /** "manage" = product manager (edit); "view" = owner stock overview (read-only). */
  mode: "manage" | "view";
  showCost: boolean;
  serverUrl: string;
  refreshKey: number;
  onChanged: () => void;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const manage = mode === "manage";
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProductsPage | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  // undefined = closed, null = new product, object = editing
  const [editing, setEditing] = useState<LocalProduct | null | undefined>(undefined);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query);
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    window.ecd.products.list({ q: debounced, page, pageSize: PAGE_SIZE }).then((result) => {
      if (active) setData(result);
    });
    return () => {
      active = false;
    };
  }, [debounced, page, refreshKey]);

  useEffect(() => {
    window.ecd.categories().then(setCategories);
  }, [refreshKey]);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const toggleStock = async (product: LocalProduct) => {
    await window.ecd.products.setStock({ slug: product.slug, inStock: !product.inStock });
    onToast(`${product.name} marked ${!product.inStock ? "in stock" : "out of stock"}.`);
    onChanged();
    onSync();
  };

  const columns = 4 + (showCost ? 1 : 0) + (manage ? 1 : 0);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow={manage ? "Catalogue" : "Inventory"}
        title={manage ? "Products" : "Stock"}
        description={
          manage
            ? "Add, edit and stock your pieces. Changes appear on the website after syncing."
            : "What is on the shelf right now. Product details are managed by the product manager."
        }
        action={
          manage ? (
            <Button onClick={() => setEditing(null)}>
              <Plus className="size-4" /> Add product
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex items-center justify-between gap-4">
        <label className="relative w-80">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, SKU or slug…"
            className="pl-10"
          />
        </label>
        <p className="text-[0.76rem] text-muted">
          {data?.total ?? 0} {(data?.total ?? 0) === 1 ? "product" : "products"}
          {debounced ? ` matching “${debounced}”` : ""}
        </p>
      </div>

      {!data ? (
        <Card className="p-10 text-center text-sm text-muted">Loading…</Card>
      ) : data.items.length === 0 ? (
        <Card className="px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">
            {debounced ? "No products match that search" : "No products yet"}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] leading-relaxed text-muted">
            {debounced
              ? "Try a shorter search, or clear it to see everything."
              : manage
                ? "Press “Sync now” in the sidebar to pull your catalogue from the website, or add a product."
                : "Press “Sync now” in the sidebar to pull the catalogue from the website."}
          </p>
        </Card>
      ) : (
        <Card>
          <table className="w-full table-fixed text-left text-[0.82rem]">
            <thead className="border-b border-line bg-shell/40 text-[0.62rem] tracking-[0.14em] text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product</th>
                <th className="w-28 px-4 py-2.5 font-semibold">Price</th>
                {showCost && <th className="w-24 px-4 py-2.5 font-semibold">Cost</th>}
                <th className="w-44 px-4 py-2.5 font-semibold">Stock</th>
                <th className="w-24 px-4 py-2.5 font-semibold">Status</th>
                {manage && <th className="w-12 px-2 py-2.5" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((product) => {
                const low = product.inStock && product.stock !== null && product.stock <= 5;
                return (
                  <tr key={product.slug} className="transition-colors hover:bg-shell/30">
                    <td className="px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-line bg-white">
                          {product.images[0] ? (
                            <img
                              src={imageUrl(serverUrl, product.images[0])}
                              alt=""
                              className="size-full object-contain p-0.5"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{product.name}</p>
                          <p className="truncate text-[0.68rem] text-muted">
                            {product.sku ? `${product.sku} · ` : ""}
                            {product.slug}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {product.price === null ? (
                        <span className="text-clay">On request</span>
                      ) : (
                        <span className="text-forest">{formatPrice(product.price)}</span>
                      )}
                    </td>

                    {showCost && (
                      <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                        {product.costPrice === null ? "—" : formatPrice(product.costPrice)}
                      </td>
                    )}

                    <td className="px-4 py-2.5">
                      {manage ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={product.inStock}
                            aria-label={`Toggle stock for ${product.name}`}
                            onClick={() => void toggleStock(product)}
                            className={cn(
                              "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                              product.inStock ? "bg-forest" : "bg-taupe",
                            )}
                          >
                            <span
                              className={cn(
                                "absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform",
                                product.inStock && "translate-x-4",
                              )}
                            />
                          </button>
                          <span
                            className={cn(
                              "truncate text-[0.72rem]",
                              low ? "text-clay" : "text-muted",
                            )}
                          >
                            {product.inStock
                              ? product.stock === null
                                ? "In stock"
                                : `${product.stock} left`
                              : "Out of stock"}
                          </span>
                        </div>
                      ) : (
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.68rem] font-medium whitespace-nowrap",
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
                      )}
                    </td>

                    <td className="px-4 py-2.5">
                      <span
                        className={
                          product.published
                            ? "rounded-full border border-moss/30 bg-moss/10 px-2 py-0.5 text-[0.64rem] text-pine"
                            : "rounded-full border border-line bg-shell px-2 py-0.5 text-[0.64rem] text-muted"
                        }
                      >
                        {product.published ? "Published" : "Draft"}
                      </span>
                      {product.dirty && (
                        <span
                          className="ml-1.5 inline-block size-1.5 rounded-full bg-clay align-middle"
                          title="Waiting to sync"
                        />
                      )}
                    </td>

                    {manage && (
                      <td className="px-2 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setEditing(product)}
                          className="rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
                          title="Edit product"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {data && pages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <p className="text-[0.74rem] text-muted">
            Showing {(data.page - 1) * PAGE_SIZE + 1}–{Math.min(data.page * PAGE_SIZE, data.total)} of{" "}
            {data.total}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
              className="flex size-8 items-center justify-center rounded-full text-forest transition-colors hover:bg-shell disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
            </button>
            {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => setPage(number)}
                className={cn(
                  "flex size-8 items-center justify-center rounded-full text-[0.76rem] transition-colors",
                  number === page ? "bg-forest text-cream" : "text-forest hover:bg-shell",
                )}
              >
                {number}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pages, current + 1))}
              disabled={page >= pages}
              className="flex size-8 items-center justify-center rounded-full text-forest transition-colors hover:bg-shell disabled:opacity-30"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}

      {manage && (
        <ProductModal
          open={editing !== undefined}
          product={editing ?? null}
          categories={categories}
          serverUrl={serverUrl}
          showCost={showCost}
          onClose={() => setEditing(undefined)}
          onSaved={(message) => {
            setEditing(undefined);
            onToast(message);
            onChanged();
            onSync();
          }}
        />
      )}
    </div>
  );
}
