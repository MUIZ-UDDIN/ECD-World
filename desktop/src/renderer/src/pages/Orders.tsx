import { useCallback, useEffect, useMemo, useState } from "react";
import { Globe, Store } from "lucide-react";
import type { Order, OrderStatus } from "../../../shared/types";
import { Card, PageHeader, Select } from "../components/ui";
import {
  STATUS_LABELS,
  STATUS_STYLES,
  cn,
  formatDateTime,
  formatPrice,
} from "../lib/format";

const STATUS_FILTERS = [
  "all",
  "new",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;

const CHANNELS = [
  { key: "all", label: "All" },
  { key: "website", label: "Website" },
  { key: "shop", label: "Shop" },
];

export default function Orders({
  refreshKey,
  onToast,
  onSync,
}: {
  refreshKey: number;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [channel, setChannel] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await window.ecd.orders.list();
    setOrders(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const counts = useMemo(
    () => ({
      all: orders.length,
      website: orders.filter((order) => order.channel !== "shop").length,
      shop: orders.filter((order) => order.channel === "shop").length,
    }),
    [orders],
  );

  const filtered = orders.filter((order) => {
    if (channel !== "all" && (order.channel === "shop" ? "shop" : "website") !== channel) {
      return false;
    }
    if (status !== "all" && order.status !== status) return false;
    return true;
  });

  const changeStatus = async (order: Order, next: OrderStatus) => {
    if (next === order.status) return;
    setSavingId(order.id);
    const previous = order.status;
    setOrders((current) =>
      current.map((item) => (item.id === order.id ? { ...item, status: next } : item)),
    );
    try {
      await window.ecd.orders.updateStatus({ id: order.id, status: next });
      onToast(`${order.reference} marked ${STATUS_LABELS[next].toLowerCase()}.`);
      onSync();
    } catch {
      setOrders((current) =>
        current.map((item) => (item.id === order.id ? { ...item, status: previous } : item)),
      );
      onToast("Could not update the order status.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Fulfilment"
        title="Orders"
        description="Website orders come in live so you can pack them, and shop sales recorded on this PC appear here too."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {CHANNELS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setChannel(item.key)}
              aria-pressed={channel === item.key}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[0.76rem] font-medium transition-colors",
                channel === item.key
                  ? "border-forest bg-forest text-cream"
                  : "border-line bg-white/70 text-forest hover:border-forest/30",
              )}
            >
              {item.label}
              <span
                className={cn(
                  "rounded-full px-1.5 text-[0.64rem]",
                  channel === item.key ? "bg-cream/20 text-cream" : "bg-shell text-muted",
                )}
              >
                {counts[item.key as keyof typeof counts]}
              </span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[0.76rem] text-muted">
          Status
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="w-40 py-1.5 text-[0.78rem]"
          >
            {STATUS_FILTERS.map((item) => (
              <option key={item} value={item}>
                {item === "all" ? "All statuses" : STATUS_LABELS[item]}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {loading ? (
        <Card className="p-10 text-center text-sm text-muted">Loading orders…</Card>
      ) : filtered.length === 0 ? (
        <Card className="px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">
            {orders.length === 0 ? "No orders yet" : "No orders match this filter"}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] leading-relaxed text-muted">
            {orders.length === 0
              ? "New orders from the website — and every shop sale you record — will show up here automatically."
              : "Try another channel or status."}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const shop = order.channel === "shop";
            return (
              <Card key={order.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[0.9rem] font-medium text-ink">{order.reference}</p>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.64rem] font-medium",
                          shop
                            ? "border-moss/30 bg-moss/15 text-pine"
                            : "border-clay/20 bg-clay/10 text-clay",
                        )}
                      >
                        {shop ? (
                          <Store className="size-3" aria-hidden />
                        ) : (
                          <Globe className="size-3" aria-hidden />
                        )}
                        {shop ? "Shop sale" : "Website order"}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[0.64rem] font-medium capitalize",
                          STATUS_STYLES[order.status] ?? "border-line bg-shell text-muted",
                        )}
                      >
                        {STATUS_LABELS[order.status] ?? order.status}
                      </span>
                      <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[0.64rem] font-medium text-muted">
                        {order.paymentMethod}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[0.78rem] text-muted">
                      {formatDateTime(order.createdAt)} · {order.customerName}
                      {order.phone && order.phone !== "—" ? ` · ${order.phone}` : ""}
                      {order.city ? ` · ${order.city}` : ""}
                    </p>
                    {!shop && order.address && (
                      <p className="mt-0.5 text-[0.72rem] text-muted">
                        {order.address}
                        {order.notes ? ` — ${order.notes}` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <p className="font-display text-xl leading-none text-forest">
                      {formatPrice(order.subtotal)}
                    </p>
                    <label className="flex items-center gap-1.5 text-[0.68rem] text-muted">
                      Status
                      <Select
                        value={order.status}
                        disabled={savingId === order.id}
                        onChange={(event) =>
                          void changeStatus(order, event.target.value as OrderStatus)
                        }
                        className="w-32 py-1 text-[0.74rem]"
                      >
                        {(
                          [
                            "new",
                            "confirmed",
                            "packed",
                            "shipped",
                            "delivered",
                            "cancelled",
                          ] as OrderStatus[]
                        ).map((item) => (
                          <option key={item} value={item}>
                            {STATUS_LABELS[item]}
                          </option>
                        ))}
                      </Select>
                    </label>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-line bg-shell/35 px-3.5 py-2.5">
                  <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
                    Items to prepare
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {order.items.map((item, index) => (
                      <li
                        key={`${item.productSlug}-${index}`}
                        className="flex items-center justify-between gap-3 text-[0.8rem]"
                      >
                        <span className="text-ink">
                          <span className="font-medium text-forest">{item.quantity} ×</span>{" "}
                          {item.name}
                        </span>
                        <span className="shrink-0 text-muted">
                          {item.unitPrice === null
                            ? "On request"
                            : formatPrice(item.unitPrice * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
