import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  ShoppingBag,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import type {
  Category,
  LocalProduct,
  Order,
  PendingSale,
  SaleRecordResult,
} from "../../../shared/types";
import { Button, Card, Input, PageHeader, Spinner } from "../components/ui";
import { LiveSearch, type LiveSearchSuggestion } from "../components/LiveSearch";
import { cn, formatDateTime, formatPrice } from "../lib/format";

const PAYMENT_METHODS = ["Cash", "Card", "Online transfer"] as const;

type CartLine = {
  slug: string;
  name: string;
  quantity: number;
  unitPrice: string;
  stock: number | null;
};

function stockLabel(product: LocalProduct) {
  if (!product.inStock) return "Out of stock";
  if (product.stock === null) return "In stock";
  return `${product.stock} left`;
}

function isToday(iso: string) {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString();
}

type PrintSale = {
  reference: string;
  createdAt: string;
  customerName: string;
  phone: string;
  paymentMethod: string;
  items: { name: string; quantity: number; unitPrice: number }[];
  subtotal: number;
  pending: boolean;
};

function printSaleFromOrder(order: Order): PrintSale {
  return {
    reference: order.reference,
    createdAt: order.createdAt,
    customerName: order.customerName || "Walk-in",
    phone: order.phone || "",
    paymentMethod: order.paymentMethod || "",
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice ?? 0,
    })),
    subtotal: order.subtotal,
    pending: false,
  };
}

function printSaleFromPending(sale: PendingSale): PrintSale {
  return {
    reference: `OFFLINE-${sale.clientId.slice(0, 6).toUpperCase()}`,
    createdAt: sale.createdAt,
    customerName: sale.customerName || "Walk-in",
    phone: sale.phone || "",
    paymentMethod: sale.paymentMethod || "",
    items: sale.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
    subtotal: sale.subtotal,
    pending: true,
  };
}

export default function Sales({
  refreshKey,
  onToast,
  onSync,
}: {
  refreshKey: number;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<string>("Cash");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{
    queued: boolean;
    order?: Order;
    sale?: PendingSale;
  } | null>(null);
  const [printSale, setPrintSale] = useState<PrintSale | null>(null);
  const [printingSale, setPrintingSale] = useState(false);

  useEffect(() => {
    if (!printSale) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPrintSale(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [printSale]);

  const printSaleSlip = async () => {
    setPrintingSale(true);
    try {
      await window.ecd.printPage();
    } catch {
      onToast("Could not open the print dialog.");
    } finally {
      setPrintingSale(false);
    }
  };

  const load = useCallback(async () => {
    const [productPage, shopOrders, categoryList] = await Promise.all([
      window.ecd.products.list({ page: 1, pageSize: 500 }),
      window.ecd.orders.list({ channel: "shop" }),
      window.ecd.categories(),
    ]);
    setProducts(productPage.items);
    setCategories(categoryList);
    setOrders(shopOrders);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const stockProducts = useMemo(() => products.filter((product) => product.inStock), [products]);

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.slug, category.name])),
    [categories],
  );

  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return stockProducts.filter((product) => {
      if (words.length === 0) return true;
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
  }, [stockProducts, query, categoryNames]);

  const productGroups = useMemo(() => {
    const known = new Set(categories.map((category) => category.slug));
    const inCategory = (product: LocalProduct, slug: string) =>
      product.categories.includes(slug) || product.primaryCategory === slug;
    const list = categories
      .map((category) => ({
        slug: category.slug,
        name: category.name,
        products: filtered.filter((product) => inCategory(product, category.slug)),
      }))
      .filter((group) => group.products.length > 0);
    const uncategorised = filtered.filter(
      (product) =>
        !product.categories.some((slug) => known.has(slug)) && !known.has(product.primaryCategory),
    );
    if (uncategorised.length > 0) {
      list.push({ slug: "uncategorised", name: "Uncategorised", products: uncategorised });
    }
    return list;
  }, [categories, filtered]);

  const searchTerm = query.trim();

  const suggestions = useMemo<LiveSearchSuggestion[]>(
    () =>
      stockProducts.map((product) => ({
        label: product.name,
        hint: [
          product.sku,
          product.categories.map((slug) => categoryNames.get(slug) ?? slug).join(", "),
          stockLabel(product),
          product.price === null ? "Set rate" : formatPrice(product.price),
        ]
          .filter(Boolean)
          .join(" · "),
        value: product.name,
      })),
    [stockProducts, categoryNames],
  );

  const total = cart.reduce(
    (sum, line) => sum + (Number.parseInt(line.unitPrice || "0", 10) || 0) * line.quantity,
    0,
  );

  const addProduct = (product: LocalProduct) => {
    setError(null);
    setReceipt(null);
    setCart((current) => {
      const existing = current.find((line) => line.slug === product.slug);
      if (existing) {
        const max = product.stock ?? 99;
        if (existing.quantity >= max) {
          setError(`${product.name} only has ${max} in stock.`);
          return current;
        }
        return current.map((line) =>
          line.slug === product.slug ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [
        ...current,
        {
          slug: product.slug,
          name: product.name,
          quantity: 1,
          unitPrice: product.price === null ? "" : String(product.price),
          stock: product.stock,
        },
      ];
    });
  };

  const updateQuantity = (slug: string, next: number) => {
    setCart((current) =>
      current.map((line) => {
        if (line.slug !== slug) return line;
        const max = line.stock ?? 99;
        const quantity = Math.min(max, Math.max(1, Number.isFinite(next) ? next : 1));
        return { ...line, quantity };
      }),
    );
  };

  const updatePrice = (slug: string, value: string) => {
    setError(null);
    setCart((current) =>
      current.map((line) =>
        line.slug === slug ? { ...line, unitPrice: value.replace(/\D/g, "").slice(0, 9) } : line,
      ),
    );
  };

  const removeLine = (slug: string) => {
    setCart((current) => current.filter((line) => line.slug !== slug));
  };

  const completeSale = async () => {
    setError(null);
    if (cart.length === 0) {
      setError("Add at least one product to the sale.");
      return;
    }
    for (const line of cart) {
      if (line.unitPrice.trim() === "") {
        setError(`Enter a price for ${line.name}.`);
        return;
      }
    }
    setBusy(true);
    try {
      const result: SaleRecordResult = await window.ecd.sales.create({
        items: cart.map((line) => ({
          slug: line.slug,
          quantity: line.quantity,
          unitPrice: Number.parseInt(line.unitPrice, 10) || 0,
        })),
        paymentMethod,
        customerName,
        phone,
      });
      if (!result.ok) {
        setError(result.error ?? "Could not record the sale.");
        void load();
        return;
      }
      setReceipt({ queued: Boolean(result.queued), order: result.order, sale: result.sale });
      setCart([]);
      setCustomerName("");
      setPhone("");
      setPaymentMethod("Cash");
      onToast(
        result.queued
          ? "Sale saved — it will sync when back online."
          : `Sale recorded · ${result.order?.reference ?? ""}`,
      );
      void load();
      onSync();
    } finally {
      setBusy(false);
    }
  };

  const todayOrders = orders.filter(
    (order) => isToday(order.createdAt) && order.status !== "cancelled",
  );
  const paymentTotals = PAYMENT_METHODS.map((method) => ({
    method,
    total: todayOrders
      .filter((order) => order.paymentMethod === method)
      .reduce((sum, order) => sum + order.subtotal, 0),
  }));
  const todayTotal = todayOrders.reduce((sum, order) => sum + order.subtotal, 0);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Counter"
        title="Record a sale"
        description="Enter what was sold at the shop and how it was paid. Stock is reduced automatically and the owner sees every sale on the dashboard."
      />

      {receipt && (
        <Card className="mb-4 border-moss/35 bg-moss/5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-full",
                  receipt.queued ? "bg-cream text-clay" : "bg-moss/20 text-pine",
                )}
              >
                {receipt.queued ? (
                  <WifiOff className="size-5" aria-hidden />
                ) : (
                  <CheckCircle2 className="size-5" aria-hidden />
                )}
              </span>
              <div>
                <p className="text-[0.62rem] font-semibold tracking-[0.16em] text-clay uppercase">
                  {receipt.queued ? "Saved offline" : "Sale recorded"}
                </p>
                <h2 className="mt-0.5 font-display text-2xl leading-tight text-forest">
                  {receipt.queued
                    ? "Waiting to sync"
                    : receipt.order?.reference ?? "Sale complete"}
                </h2>
                <p className="mt-1 text-[0.8rem] text-muted">
                  {receipt.queued
                    ? "This sale is stored on this PC with stock already reduced — it will sync automatically when the connection is back."
                    : `${receipt.order?.paymentMethod ?? ""} · ${formatPrice(
                        receipt.order?.subtotal ?? receipt.sale?.subtotal ?? 0,
                      )} · stock updated`}
                </p>
                {(receipt.order?.items ?? receipt.sale?.items ?? []).length > 0 && (
                  <ul className="mt-2 space-y-1 text-[0.78rem] text-ink">
                    {(receipt.order?.items ?? receipt.sale?.items ?? []).map((item, index) => (
                      <li key={`${item.name}-${index}`} className="flex gap-2">
                        <span className="text-muted">{item.quantity} ×</span>
                        <span>{item.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (receipt.order) setPrintSale(printSaleFromOrder(receipt.order));
                  else if (receipt.sale) setPrintSale(printSaleFromPending(receipt.sale));
                }}
              >
                <Printer className="size-3.5" /> Print invoice
              </Button>
              <Button variant="outline" size="sm" onClick={() => setReceipt(null)}>
                New sale
              </Button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_23rem] lg:items-stretch">
        <Card className="flex min-h-0 flex-col overflow-hidden p-5 lg:h-[calc(100vh-16rem)] lg:min-h-[31rem] lg:max-h-[46rem]">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Browse collections &amp; products
            </h2>
            <span className="text-[0.72rem] text-muted">
              {filtered.length} available
            </span>
          </div>
          <p className="mt-0.5 shrink-0 text-[0.68rem] text-muted">
            Expand a collection, then pick a product to add it to this sale.
          </p>
          <LiveSearch
            className="mt-3 shrink-0"
            value={query}
            onChange={setQuery}
            suggestions={suggestions}
            placeholder="Search by name, SKU or collection…"
          />

          <div className="mt-3 min-h-0 max-h-[28rem] flex-1 space-y-2 overflow-y-auto pr-1 lg:max-h-none">
            {loading ? (
              <p className="px-2 py-8 text-center text-[0.82rem] text-muted">Loading products…</p>
            ) : productGroups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-[0.82rem] text-muted">
                {searchTerm
                  ? "No in-stock products match that search."
                  : "No products in stock right now. Sync or add stock in Products."}
              </p>
            ) : (
              productGroups.map((group) => {
                const isOpen = Boolean(searchTerm) || Boolean(openGroups[group.slug]);
                return (
                  <details
                    key={group.slug}
                    open={isOpen}
                    className="group/col overflow-hidden rounded-xl border border-line bg-white/60"
                  >
                    <summary
                      onClick={(event) => {
                        event.preventDefault();
                        if (searchTerm) return;
                        setOpenGroups((current) => ({
                          ...current,
                          [group.slug]: !current[group.slug],
                        }));
                      }}
                      className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 transition-colors marker:hidden hover:bg-shell/40"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-[0.82rem] font-medium text-forest">
                        <span className="truncate">{group.name}</span>
                        <span className="rounded-full border border-line bg-cream px-2 py-0.5 text-[0.62rem] font-normal text-muted">
                          {group.products.length}{" "}
                          {group.products.length === 1 ? "product" : "products"}
                        </span>
                      </span>
                      <span className="shrink-0 text-[0.68rem] font-medium text-forest">
                        <span className="group-open/col:hidden">Expand ＋</span>
                        <span className="hidden group-open/col:inline">Collapse −</span>
                      </span>
                    </summary>
                    <div className="space-y-1.5 border-t border-line bg-cream/35 p-2">
                      {group.products.map((product) => {
                        const inCart = cart.find((line) => line.slug === product.slug);
                        const low = product.stock !== null && product.stock <= 5;
                        return (
                          <button
                            key={product.slug}
                            type="button"
                            onClick={() => addProduct(product)}
                            className={cn(
                              "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                              inCart
                                ? "border-forest/35 bg-shell/50"
                                : "border-line bg-white/60 hover:border-forest/30 hover:bg-white",
                            )}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[0.84rem] font-medium text-ink">
                                {product.name}
                              </p>
                              <p className="truncate text-[0.68rem] text-muted">
                                {product.sku ? `${product.sku} · ` : ""}
                                {product.price === null
                                  ? "Set price at sale"
                                  : formatPrice(product.price)}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[0.64rem] font-medium whitespace-nowrap",
                                  low
                                    ? "border-clay/25 bg-cream text-clay"
                                    : "border-moss/30 bg-moss/10 text-pine",
                                )}
                              >
                                {stockLabel(product)}
                              </span>
                              <span
                                className={cn(
                                  "flex size-7 items-center justify-center rounded-full",
                                  inCart ? "bg-forest text-cream" : "bg-shell text-forest",
                                )}
                              >
                                {inCart ? (
                                  <span className="text-[0.66rem] font-semibold">
                                    {inCart.quantity}
                                  </span>
                                ) : (
                                  <Plus className="size-3.5" aria-hidden />
                                )}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </details>
                );
              })
            )}
          </div>
        </Card>

        <Card className="flex min-h-0 flex-col overflow-hidden p-5 lg:h-[calc(100vh-16rem)] lg:min-h-[31rem] lg:max-h-[46rem]">
          <div className="flex shrink-0 items-center justify-between">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              This sale
            </h2>
            <span className="text-[0.72rem] text-muted">
              {cart.reduce((sum, line) => sum + line.quantity, 0)} items
            </span>
          </div>

          <div className="mt-3 min-h-0 max-h-[32rem] flex-1 space-y-3 overflow-y-auto pr-1 lg:max-h-none">
            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center">
                <ShoppingBag className="mx-auto size-6 text-muted/50" aria-hidden />
                <p className="mt-2 text-[0.8rem] text-muted">
                  Pick products from the left to add them to this sale.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {cart.map((line) => (
                  <li key={line.slug} className="rounded-xl border border-line bg-white/70 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 text-[0.8rem] font-medium text-ink">
                        {line.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(line.slug)}
                        aria-label={`Remove ${line.name}`}
                        className="rounded-full p-1 text-muted transition-colors hover:bg-blush/50 hover:text-clay"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateQuantity(line.slug, line.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="flex size-7 items-center justify-center rounded-full border border-line bg-white text-forest hover:bg-shell"
                        >
                          <Minus className="size-3" />
                        </button>
                        <input
                          aria-label={`Quantity for ${line.name}`}
                          inputMode="numeric"
                          value={line.quantity}
                          onChange={(event) =>
                            updateQuantity(
                              line.slug,
                              Number.parseInt(event.target.value.replace(/\D/g, ""), 10) || 1,
                            )
                          }
                          className="w-9 rounded-lg border border-line bg-white py-1 text-center text-[0.78rem] text-ink outline-none focus:border-forest"
                        />
                        <button
                          type="button"
                          onClick={() => updateQuantity(line.slug, line.quantity + 1)}
                          aria-label="Increase quantity"
                          className="flex size-7 items-center justify-center rounded-full border border-line bg-white text-forest hover:bg-shell"
                        >
                          <Plus className="size-3" />
                        </button>
                        {line.stock !== null && (
                          <span className="ml-1 text-[0.64rem] text-muted">of {line.stock}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[0.72rem] text-muted">₨</span>
                        <input
                          aria-label={`Unit price for ${line.name}`}
                          inputMode="numeric"
                          value={line.unitPrice}
                          onChange={(event) => updatePrice(line.slug, event.target.value)}
                          placeholder="Price"
                          className="w-20 rounded-lg border border-line bg-white px-2 py-1 text-right text-[0.78rem] text-ink outline-none focus:border-forest"
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div>
              <p className="mb-1.5 text-[0.7rem] font-medium text-forest">Payment method</p>
              <div className="grid grid-cols-3 gap-1.5">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    aria-pressed={paymentMethod === method}
                    className={cn(
                      "rounded-xl border px-2 py-2 text-[0.72rem] font-medium transition-colors",
                      paymentMethod === method
                        ? "border-forest bg-forest text-cream"
                        : "border-line bg-white/70 text-forest hover:border-forest/30",
                    )}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[0.68rem] text-muted">Customer (optional)</span>
                <Input
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Walk-in"
                  className="py-2 text-[0.8rem]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[0.68rem] text-muted">Phone (optional)</span>
                <Input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="—"
                  className="py-2 text-[0.8rem]"
                />
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
                {error}
              </p>
            )}
          </div>

          <div className="mt-3 shrink-0 border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[0.72rem] font-semibold tracking-[0.14em] text-muted uppercase">
                Total
              </span>
              <span className="font-display text-2xl text-forest">{formatPrice(total)}</span>
            </div>

            <Button
              onClick={() => void completeSale()}
              disabled={busy || cart.length === 0}
              size="lg"
              className="mt-3 w-full"
            >
              {busy && <Spinner />}
              Complete sale
            </Button>
            <p className="mt-2 text-center text-[0.68rem] text-muted">
              Stock is reduced as soon as the sale is recorded.
            </p>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Today · {todayOrders.length} {todayOrders.length === 1 ? "sale" : "sales"}
          </p>
          <p className="mt-2 font-display text-2xl text-forest">{formatPrice(todayTotal)}</p>
        </Card>
        {paymentTotals.map((item) => (
          <Card key={item.method} className="p-4">
            <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
              {item.method}
            </p>
            <p className="mt-2 font-display text-2xl text-forest">{formatPrice(item.total)}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Recent shop sales
          </h2>
          <span className="text-[0.72rem] text-muted">{orders.length} total</span>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {orders.length === 0 ? (
            <p className="px-5 py-8 text-center text-[0.82rem] text-muted">
              No shop sales yet. The first sale you record will appear here and on the owner&apos;s
              dashboard.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {orders.map((order) => (
                <li key={order.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.82rem] font-medium text-ink">
                      {order.reference}{" "}
                      <span className="font-normal text-muted">· {order.customerName}</span>
                    </p>
                    <p className="truncate text-[0.68rem] text-muted">
                      {formatDateTime(order.createdAt)} ·{" "}
                      {order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}
                    </p>
                  </div>
                  <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[0.64rem] font-medium text-muted">
                    {order.paymentMethod}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrintSale(printSaleFromOrder(order))}
                    aria-label={`Print slip for ${order.reference}`}
                    title="Print slip"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-white/70 px-2.5 py-1 text-[0.66rem] font-medium text-forest transition-colors hover:border-forest/30 hover:bg-white"
                  >
                    <Printer className="size-3.5" aria-hidden /> Print slip
                  </button>
                  <span className="w-20 text-right text-[0.82rem] font-medium text-forest">
                    {formatPrice(order.subtotal)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {printSale && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-forest/45 p-4 backdrop-blur-sm sm:p-8">
          <div className="w-full max-w-2xl">
            <div className="mb-2 flex items-center justify-end gap-2 print:hidden">
              <Button variant="outline" size="sm" onClick={() => setPrintSale(null)}>
                <X className="size-3.5" /> Close
              </Button>
              <Button size="sm" onClick={() => void printSaleSlip()} disabled={printingSale}>
                {printingSale ? <Spinner /> : <Printer className="size-3.5" />}
                Print receipt
              </Button>
            </div>
            <div className="print-slip rounded-2xl border border-line bg-white p-6 text-ink shadow-2xl sm:p-8">
              <div className="flex items-start justify-between gap-4 border-b border-neutral-300 pb-4">
                <div>
                  <p className="font-display text-2xl font-semibold text-forest">ECD World</p>
                  <p className="mt-0.5 text-[0.72rem] text-neutral-600">
                    Montessori materials · Jutial, Gilgit, Gilgit-Baltistan
                  </p>
                  <p className="text-[0.72rem] text-neutral-600">
                    +92 342 5061404 · shams.hunzai49@gmail.com
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-neutral-500 uppercase">
                    Shop sale invoice
                  </p>
                  <p className="mt-1 text-[0.95rem] font-semibold text-neutral-900">
                    {printSale.reference}
                  </p>
                  <p className="mt-1 text-[0.72rem] text-neutral-600">
                    {formatDateTime(printSale.createdAt)}
                  </p>
                  {printSale.pending && (
                    <p className="mt-1 text-[0.66rem] font-medium text-amber-700">
                      Saved offline — official number assigned after sync
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-neutral-500 uppercase">
                    Customer
                  </p>
                  <p className="mt-1 text-[0.95rem] font-semibold text-neutral-900">
                    {printSale.customerName}
                  </p>
                  {printSale.phone && (
                    <p className="text-[0.76rem] text-neutral-600">{printSale.phone}</p>
                  )}
                </div>
                <div className="text-right text-[0.76rem] text-neutral-600">
                  <p>Payment method: {printSale.paymentMethod}</p>
                  <p>Sale type: shop / counter</p>
                </div>
              </div>

              <table className="mt-5 w-full border-collapse text-left text-[0.8rem]">
                <thead>
                  <tr className="border-b-2 border-neutral-800 text-[0.64rem] tracking-[0.1em] text-neutral-600 uppercase">
                    <th className="py-2 pr-2 font-semibold">Item</th>
                    <th className="w-12 py-2 text-center font-semibold">Qty</th>
                    <th className="w-24 py-2 text-right font-semibold">Rate</th>
                    <th className="w-24 py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {printSale.items.map((item, index) => (
                    <tr key={`${item.name}-${index}`} className="border-b border-neutral-200">
                      <td className="py-2 pr-2">{item.name}</td>
                      <td className="py-2 text-center">{item.quantity}</td>
                      <td className="py-2 text-right">{formatPrice(item.unitPrice)}</td>
                      <td className="py-2 text-right">
                        {formatPrice(item.unitPrice * item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-4 flex justify-end">
                <div className="w-full max-w-xs space-y-1.5 text-[0.82rem]">
                  <div className="flex justify-between border-b border-neutral-200 pb-1.5">
                    <span className="text-neutral-600">Items subtotal</span>
                    <span>
                      {formatPrice(
                        printSale.items.reduce(
                          (sum, item) => sum + item.unitPrice * item.quantity,
                          0,
                        ),
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between pt-0.5 text-[1rem] font-semibold text-forest">
                    <span>Total</span>
                    <span>{formatPrice(printSale.subtotal)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-8 text-[0.72rem] text-neutral-600">
                <div className="border-t border-neutral-400 pt-1.5">Customer signature</div>
                <div className="border-t border-neutral-400 pt-1.5">For ECD World</div>
              </div>
              <p className="mt-4 text-center text-[0.66rem] text-neutral-500">
                Thank you for shopping with ECD World.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
