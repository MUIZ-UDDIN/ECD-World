import Link from "next/link";
import { ArrowUpRight, Banknote, ClipboardList, History, PackageX, TrendingUp } from "lucide-react";
import { PaymentPill, StatCard, StatusPill } from "@/components/owner/ui";
import { formatPrice, timeAgo } from "@/lib/owner-format";
import { getOwnerDashboard } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

export default async function OwnerDashboardPage() {
  const stats = await getOwnerDashboard();
  const max = Math.max(...stats.series.map((day) => day.revenue), 1);
  const alerts = stats.outOfStock + stats.lowStockCount;

  return (
    <div>
      <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">Overview</p>
      <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
        Dashboard
      </h1>
      <p className="mt-1.5 max-w-xl text-[0.84rem] text-muted">
        Live from your website — every order, payment and stock change as it happens.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Revenue"
          value={formatPrice(stats.revenue)}
          hint={`${formatPrice(stats.monthRevenue)} this month · avg ${formatPrice(stats.avgOrder)}`}
          icon={<Banknote className="size-4 text-forest" />}
        />
        <StatCard
          label="Profit"
          value={formatPrice(stats.profit)}
          hint={
            stats.costCoverage.total === 0
              ? "No priced orders yet"
              : stats.costCoverage.known < stats.costCoverage.total
                ? `Cost price set for ${stats.costCoverage.known} of ${stats.costCoverage.total} sold items`
                : "Revenue minus cost price"
          }
          tone={stats.profit >= 0 ? "good" : "warn"}
          icon={<TrendingUp className="size-4 text-pine" />}
        />
        <StatCard
          label="Active orders"
          value={String(stats.activeOrders)}
          hint={`${stats.orders} orders in total`}
          icon={<ClipboardList className="size-4 text-forest" />}
        />
        <StatCard
          label="Stock alerts"
          value={String(alerts)}
          hint={`${stats.outOfStock} out of stock · ${stats.lowStockCount} low stock`}
          tone={alerts > 0 ? "warn" : "default"}
          icon={<PackageX className="size-4" />}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Revenue · last 14 days
            </h2>
            <span className="text-[0.72rem] text-muted">
              {formatPrice(stats.series.reduce((sum, day) => sum + day.revenue, 0))}
            </span>
          </div>
          <div className="mt-5 flex h-40 items-end gap-1.5">
            {stats.series.map((day) => (
              <div
                key={day.date}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                title={`${day.label}: ${formatPrice(day.revenue)} · ${day.orders} orders`}
              >
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={`w-full rounded-t-md ${day.revenue > 0 ? "bg-forest/25" : "bg-sand"}`}
                    style={{
                      height: day.revenue > 0 ? `${Math.max(8, (day.revenue / max) * 100)}%` : "3px",
                    }}
                  />
                </div>
                <span className="text-[0.55rem] text-muted">{day.label.split(" ")[0]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Payment methods
          </h2>
          {stats.payments.length === 0 ? (
            <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">
              No sales yet. Once orders come in you&apos;ll see how much was paid by cash, card and
              online transfer.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {stats.payments.map((payment) => (
                <li key={payment.method} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <PaymentPill method={payment.method} />
                    <span className="text-[0.7rem] text-muted">
                      {payment.count} {payment.count === 1 ? "order" : "orders"}
                    </span>
                  </span>
                  <span className="text-[0.82rem] font-medium whitespace-nowrap text-forest">
                    {formatPrice(payment.total)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="overflow-hidden rounded-2xl border border-line bg-white/70 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5 sm:px-5">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Recent orders
            </h2>
            <Link
              href="/owner/orders"
              className="inline-flex items-center gap-1 text-[0.76rem] text-forest hover:text-clay"
            >
              All orders <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          {stats.recentOrders.length === 0 ? (
            <p className="px-5 py-10 text-center text-[0.82rem] text-muted">
              No orders yet. They appear here the moment a customer checks out.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/owner/orders/${order.id}`}
                    className="block px-4 py-3 transition-colors hover:bg-shell/40 sm:px-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[0.84rem] font-medium text-ink">
                          {order.customerName}
                        </p>
                        <p className="truncate text-[0.68rem] text-muted">
                          {order.reference} · {order.city}
                        </p>
                      </div>
                      <span className="shrink-0 font-display text-lg text-forest">
                        {order.subtotal === 0 && order.quoteCount > 0
                          ? "Quote"
                          : formatPrice(order.subtotal)}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusPill status={order.status} />
                      <PaymentPill method={order.paymentMethod} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-white/70">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5 sm:px-5">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Worker activity
            </h2>
            <Link
              href="/owner/activity"
              className="inline-flex items-center gap-1 text-[0.76rem] text-forest hover:text-clay"
            >
              All <History className="size-3.5" />
            </Link>
          </div>
          {stats.activities.length === 0 ? (
            <p className="px-4 py-8 text-[0.8rem] leading-relaxed text-muted">
              Nothing logged yet. Product changes and order updates from the desktop app appear
              here with who did them.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.activities.map((activity) => (
                <li key={activity.id} className="flex gap-2.5 px-4 py-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-shell text-[0.55rem] font-semibold text-forest uppercase">
                    {activity.worker.slice(0, 2)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[0.78rem] leading-snug text-ink">{activity.summary}</p>
                    <p className="mt-0.5 text-[0.66rem] text-muted">
                      {activity.worker} · {timeAgo(activity.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Top products
            </h2>
            <Link href="/owner/stock" className="text-[0.72rem] text-forest hover:text-clay">
              Stock
            </Link>
          </div>
          {stats.topProducts.length === 0 ? (
            <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">
              No sales yet. Once orders arrive they are ranked here by revenue.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {stats.topProducts.map((product, index) => (
                <li key={product.slug} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-display text-sm text-clay">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8rem] font-medium text-ink">{product.name}</p>
                    <p className="text-[0.68rem] text-muted">
                      {product.quantity} sold · {formatPrice(product.revenue)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Low stock
            </h2>
            <Link href="/owner/stock" className="text-[0.72rem] text-forest hover:text-clay">
              All stock
            </Link>
          </div>
          {stats.lowStock.length === 0 ? (
            <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">
              Nothing running low. Stock counts set by the product manager appear here when they
              reach 5 or fewer.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {stats.lowStock.map((product) => (
                <li key={product.slug} className="flex items-center justify-between gap-2">
                  <span className="truncate text-[0.8rem] text-ink">{product.name}</span>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.66rem] ${
                      product.inStock
                        ? "border-clay/25 bg-cream text-clay"
                        : "border-clay/30 bg-blush/40 text-clay"
                    }`}
                  >
                    {product.inStock ? `${product.stock} left` : "Out"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
