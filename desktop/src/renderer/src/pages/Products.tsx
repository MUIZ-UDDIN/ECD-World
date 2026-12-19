import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Pencil, Plus } from "lucide-react";
import type { Category, LocalProduct } from "../../../shared/types";
import { ProductModal } from "../components/ProductModal";
import { Button, PageHeader } from "../components/ui";
import { LiveSearch, type LiveSearchSuggestion } from "../components/LiveSearch";
import { cn, formatPrice, imageUrl } from "../lib/format";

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
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  // undefined = closed, null = new product, object = editing
  const [editing, setEditing] = useState<LocalProduct | null | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const [productPage, categoryList] = await Promise.all([
        window.ecd.products.list({ page: 1, pageSize: 500 }),
        window.ecd.categories(),
      ]);
      setProducts(productPage.items);
      setCategories(categoryList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const searchTerm = query.trim();
  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.slug, category.name])),
    [categories],
  );

  const matched = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return products;
    return products.filter((product) => {
      const haystack = [
        product.name,
        product.sku,
        product.slug,
        product.primaryCategory,
        ...product.categories,
        ...product.categories.map((slug) => categoryNames.get(slug) ?? ""),
      ]
        .join(" ")
        .toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [products, query, categoryNames]);

  const groups = useMemo(() => {
    const known = new Set(categories.map((category) => category.slug));
    const inCategory = (product: LocalProduct, slug: string) =>
      product.categories.includes(slug) || product.primaryCategory === slug;
    const list = categories
      .map((category) => ({
        slug: category.slug,
        name: category.name,
        products: matched.filter((product) => inCategory(product, category.slug)),
      }))
      .filter((group) => group.products.length > 0);
    const uncategorised = matched.filter(
      (product) =>
        !product.categories.some((slug) => known.has(slug)) && !known.has(product.primaryCategory),
    );
    if (uncategorised.length > 0) {
      list.push({ slug: "uncategorised", name: "Uncategorised", products: uncategorised });
    }
    return list;
  }, [categories, matched]);

  const suggestions = useMemo<LiveSearchSuggestion[]>(() => {
    const list: LiveSearchSuggestion[] = [];
    const seen = new Set<string>();
    const add = (label: string, hint: string, value: string) => {
      const key = value.trim().toLowerCase();
      if (!key || seen.has(key) || list.length >= 140) return;
      seen.add(key);
      list.push({ label, hint, value });
    };
    for (const category of categories) {
      add(category.name, "Collection", category.name);
    }
    for (const product of products) {
      add(
        product.name,
        [
          product.sku,
          product.categories.map((slug) => categoryNames.get(slug) ?? slug).join(", ") ||
            "Uncategorised",
          product.price === null ? "On request" : formatPrice(product.price),
        ]
          .filter(Boolean)
          .join(" · "),
        product.name,
      );
      if (product.sku) add(product.sku, `SKU · ${product.name}`, product.sku);
    }
    return list;
  }, [products, categories, categoryNames]);

  const toggleStock = async (product: LocalProduct) => {
    await window.ecd.products.setStock({ slug: product.slug, inStock: !product.inStock });
    onToast(`${product.name} marked ${!product.inStock ? "in stock" : "out of stock"}.`);
    onChanged();
    onSync();
  };

  const toggleGroup = (slug: string) => {
    if (searchTerm) return;
    setOpenGroups((current) => ({ ...current, [slug]: !current[slug] }));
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

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <LiveSearch
          className="w-80 max-w-full"
          value={query}
          onChange={setQuery}
          suggestions={suggestions}
          placeholder="Search by name, SKU or collection…"
        />
        <p className="text-[0.76rem] text-muted">
          {products.length} {products.length === 1 ? "product" : "products"} in {groups.length}{" "}
          {groups.length === 1 ? "collection" : "collections"}
          {searchTerm ? ` · ${matched.length} matching “${searchTerm}”` : ""}
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-white/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div>
            <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Browse collections &amp; products
            </p>
            <p className="mt-0.5 text-[0.72rem] text-muted">
              Expand a collection to see its products, toggle stock or edit — changes sync to the
              website.
            </p>
          </div>
          <span className="rounded-full bg-shell px-2.5 py-1 text-[0.68rem] text-muted">
            {groups.length} collections
          </span>
        </div>

        {loading ? (
          <p className="px-6 py-12 text-center text-[0.82rem] text-muted">Loading products…</p>
        ) : groups.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-xl text-forest">
              {searchTerm ? "No products match that search" : "No products yet"}
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[0.82rem] leading-relaxed text-muted">
              {searchTerm
                ? "Try a different name, SKU or collection, or clear the search."
                : "Press “Sync now” in the sidebar to pull your catalogue from the website, or add a product."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {groups.map((group) => {
              const open = Boolean(searchTerm) || Boolean(openGroups[group.slug]);
              return (
                <details key={group.slug} open={open} className="group/col">
                  <summary
                    onClick={(event) => {
                      event.preventDefault();
                      toggleGroup(group.slug);
                    }}
                    className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 transition-colors marker:hidden hover:bg-shell/30 sm:px-5"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-[0.86rem] font-medium text-forest">
                      <ChevronDown
                        className={cn(
                          "size-3.5 shrink-0 text-muted transition-transform",
                          open && "rotate-180",
                        )}
                        aria-hidden
                      />
                      <span className="truncate">{group.name}</span>
                      <span className="rounded-full border border-line bg-cream px-2 py-0.5 text-[0.64rem] font-normal text-muted">
                        {group.products.length}{" "}
                        {group.products.length === 1 ? "product" : "products"}
                      </span>
                    </span>
                    <span className="shrink-0 text-[0.72rem] font-medium text-forest">
                      <span className="group-open/col:hidden">Expand ＋</span>
                      <span className="hidden group-open/col:inline">Collapse −</span>
                    </span>
                  </summary>
                  <div className="border-t border-line bg-cream/35 px-3 py-1 sm:px-4">
                    <ul className="divide-y divide-line/70">
                      {group.products.map((product) => {
                        const low = product.inStock && product.stock !== null && product.stock <= 5;
                        return (
                          <li
                            key={product.slug}
                            className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-line bg-white">
                                {product.images[0] ? (
                                  <img
                                    src={imageUrl(serverUrl, product.images[0])}
                                    alt=""
                                    className="size-full object-contain p-0.5"
                                  />
                                ) : null}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-[0.82rem] font-medium text-ink">
                                  {product.name}
                                </p>
                                <p className="truncate text-[0.66rem] text-muted">
                                  {product.sku ? `${product.sku} · ` : ""}
                                  {product.slug} ·{" "}
                                  {product.price === null
                                    ? "On request"
                                    : formatPrice(product.price)}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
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
                                  "w-16 truncate text-[0.7rem]",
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

                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-2 py-0.5 text-[0.64rem]",
                                product.published
                                  ? "border-moss/30 bg-moss/10 text-pine"
                                  : "border-line bg-shell text-muted",
                              )}
                            >
                              {product.published ? "Published" : "Draft"}
                            </span>
                            {product.dirty && (
                              <span
                                className="inline-block size-1.5 shrink-0 rounded-full bg-clay"
                                title="Waiting to sync"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => setEditing(product)}
                              className="shrink-0 rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
                              title="Edit product"
                              aria-label={`Edit ${product.name}`}
                            >
                              <Pencil className="size-4" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </div>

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
          void load();
          onSync();
        }}
      />
    </div>
  );
}
