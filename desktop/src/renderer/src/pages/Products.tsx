import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react";
import type { Category, LocalProduct, ProductsPage } from "../../../shared/types";
import { ProductModal } from "../components/ProductModal";
import { Button, Card, PageHeader } from "../components/ui";
import { LiveSearch, type LiveSearchSuggestion } from "../components/LiveSearch";
import { cn, formatPrice, imageUrl } from "../lib/format";

const PAGE_SIZE = 12;

export default function Products({
  serverUrl,
  refreshKey,
  onChanged,
  onToast,
  onSync,
}: {
  serverUrl: string;
  refreshKey: number;
  onChanged: () => void;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProductsPage | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [openCollections, setOpenCollections] = useState<Record<string, LocalProduct[]>>({});
  const [collectionLoading, setCollectionLoading] = useState<string | null>(null);
  const [collectionError, setCollectionError] = useState<string | null>(null);
  // undefined = closed, null = new product, object = editing
  const [editing, setEditing] = useState<LocalProduct | null | undefined>(undefined);
  const [suggestions, setSuggestions] = useState<LiveSearchSuggestion[]>([]);

  useEffect(() => {
    let active = true;
    void window.ecd.products
      .list({ page: 1, pageSize: 500 })
      .then((result) => {
        if (!active) return;
        setSuggestions(
          result.items.map((product) => ({
            label: product.name,
            hint: [
              product.sku,
              product.categories.join(", "),
              product.price === null ? "No price" : formatPrice(product.price),
            ]
              .filter(Boolean)
              .join(" · "),
            value: product.name,
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const reloadCategories = () => {
    void window.ecd.categories().then(setCategories);
  };

  const toggleCollection = async (slug: string) => {
    if (Object.prototype.hasOwnProperty.call(openCollections, slug)) {
      setOpenCollections((current) => {
        const next = { ...current };
        delete next[slug];
        return next;
      });
      return;
    }
    setCollectionLoading(slug);
    setCollectionError(null);
    try {
      const result = await window.ecd.products.list({ category: slug, page: 1, pageSize: 100 });
      setOpenCollections((current) => ({ ...current, [slug]: result.items }));
    } catch {
      setCollectionError("Could not load this collection.");
    } finally {
      setCollectionLoading(null);
    }
  };

  useEffect(() => {
    setOpenCollections({});
  }, [refreshKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query);
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    window.ecd.products
      .list({ q: debounced, category, page, pageSize: PAGE_SIZE })
      .then((result) => {
        if (active) setData(result);
      });
    return () => {
      active = false;
    };
  }, [debounced, category, page, refreshKey]);

  useEffect(() => {
    let active = true;
    window.ecd.categories().then((result) => {
      if (active) setCategories(result);
    });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const toggleStock = async (product: LocalProduct) => {
    await window.ecd.products.setStock({ slug: product.slug, inStock: !product.inStock });
    onToast(`${product.name} marked ${!product.inStock ? "in stock" : "out of stock"}.`);
    onChanged();
    onSync();
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        description="Add, edit and stock your pieces. Changes sync to the website instantly."
        action={
          <Button onClick={() => setEditing(null)}>
            <Plus className="size-4" /> Add product
          </Button>
        }
      />

      <div className="mb-4 flex items-center justify-between gap-4">
        <LiveSearch
          className="w-80"
          value={query}
          onChange={setQuery}
          suggestions={suggestions}
          placeholder="Search by name, SKU or slug…"
        />
        <p className="text-[0.76rem] text-muted">
          {data?.total ?? 0} {(data?.total ?? 0) === 1 ? "product" : "products"}
          {category ? ` in ${categories.find((item) => item.slug === category)?.name ?? category}` : ""}
          {debounced ? ` matching “${debounced}”` : ""}
        </p>
      </div>

      <div
        className="mb-4 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Browse by collection"
      >
        <button
          type="button"
          onClick={() => {
            setCategory("");
            setPage(1);
          }}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.74rem] font-medium transition-colors",
            !category
              ? "border-forest bg-forest text-cream"
              : "border-line bg-white/70 text-forest hover:border-forest/30",
          )}
        >
          All
          <span
            className={cn(
              "rounded-full px-1.5 text-[0.62rem]",
              !category ? "bg-cream/20 text-cream" : "bg-shell text-muted",
            )}
          >
            {data?.allTotal ?? 0}
          </span>
        </button>
        {categories.map((item) => {
          const active = category === item.slug;
          return (
            <button
              key={item.slug}
              type="button"
              onClick={() => {
                setCategory(item.slug);
                setPage(1);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.74rem] font-medium transition-colors",
                active
                  ? "border-forest bg-forest text-cream"
                  : "border-line bg-white/70 text-forest hover:border-forest/30",
              )}
            >
              {item.name}
              <span
                className={cn(
                  "rounded-full px-1.5 text-[0.62rem]",
                  active ? "bg-cream/20 text-cream" : "bg-shell text-muted",
                )}
              >
                {item.count ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {categories.length > 0 && (
        <div className="mb-4 rounded-2xl border border-line bg-white/60">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <p className="text-[0.68rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Products by collection
            </p>
            <span className="text-[0.68rem] text-muted">
              Expand a collection to see stock and products
            </span>
          </div>
          {collectionError && (
            <p className="border-b border-line px-4 py-2 text-[0.72rem] text-clay">{collectionError}</p>
          )}
          <ul className="divide-y divide-line">
            {categories.map((cat) => {
              const items = openCollections[cat.slug];
              const open = items !== undefined;
              return (
                <li key={cat.slug}>
                  <button
                    type="button"
                    onClick={() => void toggleCollection(cat.slug)}
                    aria-expanded={open}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-shell/30"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-[0.8rem] font-medium text-forest">
                      <ChevronDown
                        className={cn(
                          "size-3.5 shrink-0 text-muted transition-transform",
                          open && "rotate-180",
                        )}
                        aria-hidden
                      />
                      <span className="truncate">{cat.name}</span>
                      <span className="rounded-full bg-shell px-2 py-0.5 text-[0.62rem] font-normal text-muted">
                        {cat.count ?? 0}
                      </span>
                    </span>
                    <span className="shrink-0 text-[0.68rem] text-muted">
                      {collectionLoading === cat.slug ? "Loading…" : open ? "Hide" : "Show products"}
                    </span>
                  </button>
                  {open && (
                    <div className="border-t border-line bg-cream/50 px-4 py-2.5">
                      {items.length === 0 ? (
                        <p className="text-[0.74rem] text-muted">No products in this collection yet.</p>
                      ) : (
                        <ul className="grid gap-1.5 sm:grid-cols-2">
                          {items.map((product) => {
                            const low =
                              product.inStock && product.stock !== null && product.stock <= 5;
                            return (
                              <li
                                key={product.slug}
                                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-white/70 px-2.5 py-1.5"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-[0.78rem] font-medium text-ink">
                                    {product.name}
                                  </p>
                                  <p className="truncate text-[0.64rem] text-muted">
                                    {product.sku ? `${product.sku} · ` : ""}
                                    {product.price === null ? "On request" : formatPrice(product.price)}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span
                                    className={cn(
                                      "rounded-full border px-2 py-0.5 text-[0.62rem] font-medium whitespace-nowrap",
                                      !product.inStock
                                        ? "border-clay/30 bg-blush/40 text-clay"
                                        : low
                                          ? "border-clay/25 bg-cream text-clay"
                                          : "border-moss/30 bg-moss/10 text-pine",
                                    )}
                                  >
                                    {!product.inStock
                                      ? "Out"
                                      : product.stock === null
                                        ? "In stock"
                                        : `${product.stock} left`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setEditing(product)}
                                    aria-label={`Edit ${product.name}`}
                                    title="Edit product"
                                    className="rounded-full p-1.5 text-muted transition-colors hover:bg-shell hover:text-forest"
                                  >
                                    <Pencil className="size-3.5" />
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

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
              : "Press “Sync now” in the sidebar to pull your catalogue from the website, or add a product."}
          </p>
        </Card>
      ) : (
        <Card>
          <table className="w-full table-fixed text-left text-[0.82rem]">
            <thead className="border-b border-line bg-shell/40 text-[0.62rem] tracking-[0.14em] text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product</th>
                <th className="w-28 px-4 py-2.5 font-semibold">Price</th>
                <th className="w-44 px-4 py-2.5 font-semibold">Stock</th>
                <th className="w-24 px-4 py-2.5 font-semibold">Status</th>
                <th className="w-12 px-2 py-2.5" />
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

                    <td className="px-4 py-2.5">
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
                        <span className={cn("truncate text-[0.72rem]", low ? "text-clay" : "text-muted")}>
                          {product.inStock
                            ? product.stock === null
                              ? "In stock"
                              : `${product.stock} left`
                            : "Out of stock"}
                        </span>
                      </div>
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

      <ProductModal
        open={editing !== undefined}
        product={editing ?? null}
        categories={categories}
        serverUrl={serverUrl}
        showCost={false}
        onClose={() => setEditing(undefined)}
        onSaved={(message) => {
          setEditing(undefined);
          onToast(message);
          onChanged();
          onSync();
        }}
        onCategoryCreated={() => {
          reloadCategories();
          onSync();
        }}
      />
    </div>
  );
}
