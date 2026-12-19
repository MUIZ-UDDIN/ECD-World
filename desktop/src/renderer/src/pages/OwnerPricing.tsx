import { useCallback, useEffect, useMemo, useState } from "react";
import { PiggyBank, Save, TrendingUp, Wallet } from "lucide-react";
import type { LocalProduct } from "../../../shared/types";
import { Button, Card, Input, PageHeader, Spinner } from "../components/ui";
import { LiveSearch, type LiveSearchSuggestion } from "../components/LiveSearch";
import { cn, formatPrice, imageUrl } from "../lib/format";

type Draft = { cost: string; price: string };

function draftOf(product: LocalProduct): Draft {
  return {
    cost: product.costPrice === null ? "" : String(product.costPrice),
    price: product.price === null ? "" : String(product.price),
  };
}

function parseMoney(value: string): number | null {
  const digits = value.replace(/[^\d]/g, "");
  if (digits === "") return null;
  return Math.min(99_999_999, Number.parseInt(digits, 10));
}

export default function OwnerPricing({
  serverUrl,
  refreshKey,
  onToast,
  onSync,
}: {
  serverUrl: string;
  refreshKey: number;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [savingSlug, setSavingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await window.ecd.products.list({ page: 1, pageSize: 500 });
    setProducts(result.items);
    const next: Record<string, Draft> = {};
    for (const product of result.items) next[product.slug] = draftOf(product);
    setDrafts(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return products;
    return products.filter((product) => {
      const haystack = [product.name, product.sku, product.slug, ...product.categories]
        .join(" ")
        .toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [products, query]);

  const suggestions = useMemo<LiveSearchSuggestion[]>(
    () =>
      products.map((product) => ({
        label: product.name,
        hint: [
          product.sku,
          product.categories.join(", "),
          product.price === null ? "No selling rate" : formatPrice(product.price),
          product.costPrice === null ? "No cost" : `Cost ${formatPrice(product.costPrice)}`,
        ]
          .filter(Boolean)
          .join(" · "),
        value: product.name,
      })),
    [products],
  );

  const stats = useMemo(() => {
    let costKnown = 0;
    let stockValue = 0;
    let potential = 0;
    let marginTotal = 0;
    let marginCount = 0;
    let missingCost = 0;
    for (const product of products) {
      const draft = drafts[product.slug] ?? draftOf(product);
      const cost = parseMoney(draft.cost);
      const price = parseMoney(draft.price);
      if (cost !== null) costKnown += 1;
      else missingCost += 1;
      if (product.stock !== null && product.stock > 0) {
        if (cost !== null) stockValue += cost * product.stock;
        if (cost !== null && price !== null) potential += (price - cost) * product.stock;
      }
      if (cost !== null && price !== null && price > 0) {
        marginTotal += ((price - cost) / price) * 100;
        marginCount += 1;
      }
    }
    return {
      costKnown,
      missingCost,
      stockValue,
      potential,
      avgMargin: marginCount ? Math.round(marginTotal / marginCount) : null,
    };
  }, [products, drafts]);

  const saveRow = async (product: LocalProduct) => {
    const draft = drafts[product.slug] ?? draftOf(product);
    setError(null);
    setSavingSlug(product.slug);
    try {
      const updated = await window.ecd.products.savePricing({
        slug: product.slug,
        price: parseMoney(draft.price),
        costPrice: parseMoney(draft.cost),
      });
      setProducts((current) =>
        current.map((item) => (item.slug === product.slug ? updated : item)),
      );
      setDrafts((current) => ({ ...current, [product.slug]: draftOf(updated) }));
      onToast(`Pricing saved for ${updated.name} — syncing to the website.`);
      onSync();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save pricing.");
    } finally {
      setSavingSlug(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Owner only"
        title="Pricing & profit"
        description="Enter what each product costs you (bought/made) and what you sell it for. Profit and margin update as you type. Only the owner desktop login can see these buying rates."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Products
            </p>
            <PiggyBank className="size-4 text-forest" aria-hidden />
          </div>
          <p className="mt-2 font-display text-2xl text-forest">{products.length}</p>
          <p className="mt-1 text-[0.68rem] text-muted">
            {stats.costKnown} with buying rate · {stats.missingCost} missing cost
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Stock value at cost
            </p>
            <Wallet className="size-4 text-clay" aria-hidden />
          </div>
          <p className="mt-2 font-display text-2xl text-forest">{formatPrice(stats.stockValue)}</p>
          <p className="mt-1 text-[0.68rem] text-muted">Money tied up in tracked stock</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Potential profit on stock
            </p>
            <TrendingUp className="size-4 text-pine" aria-hidden />
          </div>
          <p
            className={cn(
              "mt-2 font-display text-2xl",
              stats.potential >= 0 ? "text-pine" : "text-clay",
            )}
          >
            {formatPrice(stats.potential)}
          </p>
          <p className="mt-1 text-[0.68rem] text-muted">
            If all tracked stock sells at the selling rate
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Average margin
          </p>
          <p className="mt-2 font-display text-2xl text-forest">
            {stats.avgMargin === null ? "—" : `${stats.avgMargin}%`}
          </p>
          <p className="mt-1 text-[0.68rem] text-muted">Average across products with both rates</p>
        </Card>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <LiveSearch
          className="w-80"
          value={query}
          onChange={setQuery}
          suggestions={suggestions}
          placeholder="Search by name, SKU or collection…"
        />
        <p className="text-[0.74rem] text-muted">
          {filtered.length} of {products.length} products
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-4 py-2.5 text-[0.8rem] text-clay">
          {error}
        </p>
      )}

      {loading ? (
        <Card className="mt-4 p-10 text-center text-sm text-muted">Loading products…</Card>
      ) : filtered.length === 0 ? (
        <Card className="mt-4 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">No products match that search</p>
        </Card>
      ) : (
        <Card className="mt-4 overflow-hidden">
          <table className="w-full text-left text-[0.82rem]">
            <thead className="border-b border-line bg-shell/40 text-[0.62rem] tracking-[0.14em] text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product</th>
                <th className="w-36 px-3 py-2.5 font-semibold">Bought at (PKR)</th>
                <th className="w-36 px-3 py-2.5 font-semibold">Sells at (PKR)</th>
                <th className="w-28 px-3 py-2.5 font-semibold">Profit / unit</th>
                <th className="w-20 px-3 py-2.5 font-semibold">Margin</th>
                <th className="w-24 px-3 py-2.5 font-semibold">Stock</th>
                <th className="w-24 px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((product) => {
                const draft = drafts[product.slug] ?? draftOf(product);
                const cost = parseMoney(draft.cost);
                const price = parseMoney(draft.price);
                const profit = cost !== null && price !== null ? price - cost : null;
                const margin =
                  profit !== null && price !== null && price > 0
                    ? Math.round((profit / price) * 100)
                    : null;
                const dirty =
                  (cost ?? null) !== product.costPrice || (price ?? null) !== product.price;
                const saving = savingSlug === product.slug;
                return (
                  <tr key={product.slug} className="align-middle transition-colors hover:bg-shell/25">
                    <td className="px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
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
                          <p className="truncate font-medium text-ink">
                            {product.name}
                            {product.dirty && (
                              <span
                                className="ml-1.5 inline-block size-1.5 rounded-full bg-clay align-middle"
                                title="Waiting to sync"
                              />
                            )}
                          </p>
                          <p className="truncate text-[0.68rem] text-muted">
                            {product.sku ? `${product.sku} · ` : ""}
                            {product.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Input
                        inputMode="numeric"
                        aria-label={`Buying rate for ${product.name}`}
                        value={draft.cost}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [product.slug]: {
                              ...draft,
                              cost: event.target.value.replace(/[^\d]/g, "").slice(0, 8),
                            },
                          }))
                        }
                        placeholder="Cost"
                        className="py-1.5 text-right text-[0.8rem]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <Input
                        inputMode="numeric"
                        aria-label={`Selling rate for ${product.name}`}
                        value={draft.price}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [product.slug]: {
                              ...draft,
                              price: event.target.value.replace(/[^\d]/g, "").slice(0, 8),
                            },
                          }))
                        }
                        placeholder="On request"
                        className="py-1.5 text-right text-[0.8rem]"
                      />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {profit === null ? (
                        <span className="text-[0.76rem] text-muted">—</span>
                      ) : (
                        <span
                          className={cn(
                            "font-medium",
                            profit >= 0 ? "text-pine" : "text-clay",
                          )}
                        >
                          {formatPrice(profit)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {margin === null ? (
                        <span className="text-[0.76rem] text-muted">—</span>
                      ) : (
                        <span className={cn("text-[0.76rem]", margin >= 0 ? "text-forest" : "text-clay")}>
                          {margin}%
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] whitespace-nowrap text-muted">
                      {!product.inStock
                        ? "Out"
                        : product.stock === null
                          ? "Untracked"
                          : `${product.stock} left`}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button
                        size="sm"
                        variant={dirty ? "primary" : "outline"}
                        onClick={() => void saveRow(product)}
                        disabled={!dirty || saving}
                        className="px-3"
                      >
                        {saving ? <Spinner /> : <Save className="size-3.5" />}
                        {saving ? "Saving" : "Save"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
        Profit / unit = selling rate − buying rate. Saving marks the product for sync; the website
        dashboard also uses these rates to calculate profit on every order.
      </p>
    </div>
  );
}
