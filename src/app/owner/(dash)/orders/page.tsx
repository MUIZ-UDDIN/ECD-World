import Link from "next/link";
import { Search } from "lucide-react";
import { OrdersFilter } from "@/components/owner/orders-filter";
import { ExportLink, PaymentPill, StatusPill } from "@/components/owner/ui";
import { formatDate, formatPrice, STATUS_LABELS } from "@/lib/owner-format";
import { getOwnerOrders } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

const STATUSES = ["all", "new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export default async function OwnerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { status = "all", q = "" } = await searchParams;
  const active = STATUSES.includes(status) ? status : "all";
  const orders = await getOwnerOrders({ status: active, q });
  const exportParams = new URLSearchParams({ type: "orders" });
  if (active !== "all") exportParams.set("status", active);
  if (q) exportParams.set("q", q);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">Sales</p>
          <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Orders
          </h1>
          <p className="mt-1.5 text-[0.84rem] text-muted">
            {orders.length} {orders.length === 1 ? "order" : "orders"}
            {active !== "all" ? ` · ${STATUS_LABELS[active]}` : ""}
            {q ? ` · matching “${q}”` : ""}
          </p>
        </div>
        <ExportLink href={`/api/owner/export?${exportParams.toString()}`} />
      </div>

      <div className="mt-5 sm:hidden">
        <OrdersFilter active={active} q={q} />
      </div>

      <div className="mt-5 hidden flex-wrap gap-1.5 sm:flex">
        {STATUSES.map((item) => (
          <Link
            key={item}
            href={
              item === "all"
                ? `/owner/orders${q ? `?q=${encodeURIComponent(q)}` : ""}`
                : `/owner/orders?status=${item}${q ? `&q=${encodeURIComponent(q)}` : ""}`
            }
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[0.76rem] font-medium transition-colors ${
              active === item
                ? "border-forest bg-forest text-cream"
                : "border-line bg-white/70 text-forest hover:border-forest/30"
            }`}
          >
            {STATUS_LABELS[item]}
          </Link>
        ))}
      </div>

      <form action="/owner/orders" className="mt-3 flex gap-2">
        {active !== "all" && <input type="hidden" name="status" value={active} />}
        <label className="relative flex-1">
          <span className="sr-only">Search orders</span>
          <Search
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            name="q"
            defaultValue={q}
            placeholder="Reference, customer, phone or city…"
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

      {orders.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">No orders here</p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">
            {q || active !== "all"
              ? "Try clearing the filter or search."
              : "New checkouts from the website appear here immediately."}
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-2.5">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/owner/orders/${order.id}`}
                className="block rounded-2xl border border-line bg-white/70 p-4 transition-colors hover:border-forest/20 hover:bg-white"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[0.86rem] font-medium text-ink">{order.reference}</p>
                    <p className="mt-0.5 truncate text-[0.72rem] text-muted">
                      {formatDate(order.createdAt)} · {order.customerName} · {order.city}
                    </p>
                  </div>
                  <p className="shrink-0 font-display text-lg text-forest">
                    {order.subtotal === 0 && order.quoteCount > 0
                      ? "Quote"
                      : formatPrice(order.subtotal)}
                  </p>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <StatusPill status={order.status} />
                  <PaymentPill method={order.paymentMethod} />
                  <span className="text-[0.68rem] text-muted">
                    {order.items.length} {order.items.length === 1 ? "item" : "items"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
