import { useEffect, useState } from "react";
import { MessageCircle, Search } from "lucide-react";
import type { Order, OrderStatus } from "../../../shared/types";
import { Button, Card, Input, Modal, PageHeader, Select, StatusPill } from "../components/ui";
import { cn, formatDate, formatDateTime, formatPrice, STATUS_LABELS, waNumber } from "../lib/format";

const STATUSES = ["all", "new", "confirmed", "packed", "shipped", "delivered", "cancelled"];
const UPDATE_STATUSES: OrderStatus[] = [
  "new",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
];
const PAYMENT_OPTIONS = ["Cash", "Card", "Online transfer", "Cash on delivery"];

export default function Orders({
  refreshKey,
  onToast,
  onSync,
}: {
  refreshKey: number;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [selected, setSelected] = useState<Order | null>(null);

  useEffect(() => {
    let active = true;
    window.ecd.orders.list({ status, q: query }).then((list) => {
      if (active) setOrders(list);
    });
    return () => {
      active = false;
    };
  }, [status, query, refreshKey]);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Operations"
        title="Orders"
        description="Every checkout sent from the website. New orders arrive here when the app syncs."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUSES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setStatus(item)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-[0.76rem] font-medium transition-colors",
                status === item
                  ? "border-forest bg-forest text-cream"
                  : "border-line bg-white/70 text-forest hover:border-forest/30",
              )}
            >
              {STATUS_LABELS[item]}
            </button>
          ))}
        </div>

        <label className="relative w-64">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Reference, name, phone…"
            className="pl-10"
          />
        </label>
      </div>

      {!orders ? (
        <Card className="p-10 text-center text-sm text-muted">Loading…</Card>
      ) : orders.length === 0 ? (
        <Card className="px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">No orders here yet</p>
          <p className="mx-auto mt-2 max-w-md text-[0.82rem] leading-relaxed text-muted">
            When a customer checks out on the website, the order is pulled in on the next sync.
            Press <span className="font-medium text-forest">Sync now</span> in the sidebar to check.
          </p>
        </Card>
      ) : (
        <Card>
          <table className="w-full text-left text-[0.82rem]">
            <thead className="border-b border-line bg-shell/40 text-[0.62rem] tracking-[0.14em] text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Reference</th>
                <th className="px-4 py-2.5 font-semibold">Customer</th>
                <th className="hidden w-16 px-4 py-2.5 font-semibold xl:table-cell">Items</th>
                <th className="w-28 px-4 py-2.5 text-right font-semibold">Total</th>
                <th className="w-28 px-4 py-2.5 font-semibold">Status</th>
                <th className="w-20 px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {orders.map((order) => (
                <tr key={order.id} className="transition-colors hover:bg-shell/30">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{order.reference}</p>
                    <p className="text-[0.68rem] text-muted">
                      {formatDate(order.createdAt)} · {order.paymentMethod}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="truncate text-ink">{order.customerName}</p>
                    <p className="truncate text-[0.68rem] text-muted">{order.city}</p>
                  </td>
                  <td className="hidden px-4 py-3 text-muted xl:table-cell">{order.items.length}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {order.subtotal === 0 && order.quoteCount > 0 ? (
                      <span className="text-clay">Quote</span>
                    ) : (
                      <span className="text-forest">{formatPrice(order.subtotal)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={order.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="outline" size="sm" onClick={() => setSelected(order)}>
                      Open
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {selected && (
        <OrderDetail
          order={selected}
          onClose={() => setSelected(null)}
          onUpdated={(next) => {
            setSelected(next);
            setOrders((current) =>
              current ? current.map((order) => (order.id === next.id ? next : order)) : current,
            );
          }}
          onToast={onToast}
          onSync={onSync}
        />
      )}
    </div>
  );
}

function OrderDetail({
  order,
  onClose,
  onUpdated,
  onToast,
  onSync,
}: {
  order: Order;
  onClose: () => void;
  onUpdated: (order: Order) => void;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [payment, setPayment] = useState(order.paymentMethod);
  const [saving, setSaving] = useState(false);
  const wa = waNumber(order.phone);
  const dirty = status !== order.status || payment !== order.paymentMethod;
  const paymentChoices = PAYMENT_OPTIONS.includes(order.paymentMethod)
    ? PAYMENT_OPTIONS
    : [...PAYMENT_OPTIONS, order.paymentMethod];

  useEffect(() => {
    setStatus(order.status);
    setPayment(order.paymentMethod);
  }, [order.id, order.status, order.paymentMethod]);

  const updateOrder = async () => {
    setSaving(true);
    try {
      await window.ecd.orders.update({ id: order.id, status, paymentMethod: payment });
      onUpdated({ ...order, status, paymentMethod: payment });
      onToast(`${order.reference} saved — ${STATUS_LABELS[status].toLowerCase()} · ${payment}.`);
      onSync();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={order.reference}
      subtitle={`${formatDateTime(order.createdAt)} · ${order.paymentMethod}`}
      footer={
        <>
          {wa && (
            <a
              href={`https://wa.me/${wa}`}
              target="_blank"
              rel="noreferrer"
              className="mr-auto inline-flex items-center gap-2 rounded-full border border-forest/20 px-4 py-2.5 text-[0.8rem] font-medium text-forest transition-colors hover:border-forest/40 hover:bg-shell"
            >
              <MessageCircle className="size-4" /> Message customer
            </a>
          )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={updateOrder} disabled={saving || !dirty}>
            Save order
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-5 gap-5">
        <div className="col-span-3 space-y-4">
          <Card className="overflow-hidden">
            <table className="w-full text-left text-[0.82rem]">
              <tbody className="divide-y divide-line">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{item.name}</p>
                      <p className="text-[0.68rem] text-muted">{item.productSlug}</p>
                    </td>
                    <td className="px-2 py-3 text-muted">× {item.quantity}</td>
                    <td className="px-4 py-3 text-right">
                      {item.unitPrice === null ? (
                        <span className="text-clay">On request</span>
                      ) : (
                        <span className="text-forest">{formatPrice(item.unitPrice * item.quantity)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-line bg-shell/40 px-4 py-3 text-[0.82rem]">
              <div className="flex justify-between">
                <span className="text-muted">Priced subtotal</span>
                <span className="font-medium text-forest">{formatPrice(order.subtotal)}</span>
              </div>
              {order.quoteCount > 0 && (
                <div className="mt-1 flex justify-between">
                  <span className="text-muted">On request</span>
                  <span className="text-clay">
                    {order.quoteCount} {order.quoteCount === 1 ? "item" : "items"}
                  </span>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[0.68rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Delivery
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-[0.82rem]">
              <div>
                <dt className="text-[0.66rem] tracking-[0.1em] text-muted uppercase">Name</dt>
                <dd className="mt-0.5 text-ink">{order.customerName}</dd>
              </div>
              <div>
                <dt className="text-[0.66rem] tracking-[0.1em] text-muted uppercase">Phone</dt>
                <dd className="mt-0.5 text-ink">{order.phone}</dd>
              </div>
              <div>
                <dt className="text-[0.66rem] tracking-[0.1em] text-muted uppercase">City</dt>
                <dd className="mt-0.5 text-ink">{order.city}</dd>
              </div>
              <div>
                <dt className="text-[0.66rem] tracking-[0.1em] text-muted uppercase">Payment</dt>
                <dd className="mt-0.5 text-ink">{order.paymentMethod}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[0.66rem] tracking-[0.1em] text-muted uppercase">Address</dt>
                <dd className="mt-0.5 whitespace-pre-line text-ink">{order.address}</dd>
              </div>
              {order.notes && (
                <div className="col-span-2">
                  <dt className="text-[0.66rem] tracking-[0.1em] text-muted uppercase">Notes</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-ink">{order.notes}</dd>
                </div>
              )}
            </dl>
          </Card>
        </div>

        <div className="col-span-2 space-y-4">
          <Card className="p-4">
            <p className="text-[0.68rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Status &amp; payment
            </p>
            <label className="mt-3 block">
              <span className="mb-1 block text-[0.66rem] tracking-[0.1em] text-muted uppercase">
                Order status
              </span>
              <Select
                value={status}
                onChange={(event) => setStatus(event.target.value as OrderStatus)}
                className="capitalize"
              >
                {UPDATE_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {STATUS_LABELS[item]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="mt-3 block">
              <span className="mb-1 block text-[0.66rem] tracking-[0.1em] text-muted uppercase">
                Payment received by
              </span>
              <Select value={payment} onChange={(event) => setPayment(event.target.value)}>
                {paymentChoices.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </Select>
            </label>
            <p className="mt-2 text-[0.7rem] leading-relaxed text-muted">
              Both sync back to the website and to the owner&apos;s online dashboard.
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-[0.68rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Summary
            </p>
            <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
              {order.items.length} {order.items.length === 1 ? "line item" : "line items"} ·{" "}
              {formatPrice(order.subtotal)}
              {order.quoteCount > 0 ? ` + ${order.quoteCount} to quote` : ""}
            </p>
          </Card>
        </div>
      </div>
    </Modal>
  );
}
