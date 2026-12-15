import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Banknote,
  Boxes,
  ClipboardList,
  PackageX,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import type { DashboardStats } from "../../../shared/types";
import { Card, PageHeader, StatusPill } from "../components/ui";
import { formatPrice, timeAgo } from "../lib/format";

export type Page = "dashboard" | "products" | "orders" | "settings";

export default function Dashboard({
  refreshKey,
  onNavigate,
  lastSyncAt,
}: {
  refreshKey: number;
  onNavigate: (page: Page) => void;
  lastSyncAt: string;
}) {
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    let active = true;
    window.ecd.dashboard().then((data) => {
      if (active) setStats(data);
    });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (!stats) {
    return <div className="p-10 text-sm text-muted">Loading…</div>;
  }

  const max = Math.max(...stats.series.map((day) => day.revenue), 1);
  const alerts = stats.outOfStock + stats.lowStockCount;

  const cards = [
    {
      label: "Revenue",
      value: formatPrice(stats.revenue),
      hint: `${formatPrice(stats.monthRevenue)} this month · avg ${formatPrice(stats.avgOrder)}`,
      icon: Banknote,
      tone: "text-forest",
    },
    {
      label: "Profit",
      value: formatPrice(stats.profit),
      hint:
        stats.costCoverage.total === 0
          ? "No priced orders yet"
          : stats.costCoverage.known < stats.costCoverage.total
            ? `Cost price set for ${stats.costCoverage.known} of ${stats.costCoverage.total} sold items`
            : "Revenue minus cost price",
      icon: TrendingUp,
      tone: stats.profit >= 0 ? "text-pine" : "text-clay",
    },
    {
      label: "Active orders",
      value: String(stats.activeOrders),
      hint: `${stats.orders} orders in total`,
      icon: ClipboardList,
      tone: "text-forest",
    },
    {
      label: "Stock alerts",
      value: String(alerts),
      hint: `${stats.outOfStock} out of stock · ${stats.lowStockCount} low stock`,
      icon: PackageX,
      tone: alerts > 0 ? "text-clay" : "text-forest",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description={
          lastSyncAt
            ? `Live summary of your shop · last synced ${timeAgo(lastSyncAt)}`
            : "Live summary of your shop · not synced yet"
        }
      />

      <div className="grid grid-cols-4 gap-3">
        {cards.map((card) => (
          <Card key={card.label} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[0.62rem] font-semibold tracking-[0.16em] text-muted uppercase">
                {card.label}
              </p>
              <card.icon className={`size-4 ${card.tone}`} aria-hidden />
            </div>
            <p className={`mt-3 font-display text-[1.9rem] leading-none ${card.tone}`}>
              {card.value}
            </p>
            <p className="mt-2 text-[0.7rem] leading-snug text-muted">{card.hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-4">
        <Card className="col-span-2 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Revenue · last 14 days
            </h2>
            <span className="text-[0.72rem] text-muted">{formatPrice(stats.series.reduce((s, d) => s + d.revenue, 0))}</span>
          </div>

          <div className="mt-5 flex h-44 items-end gap-1.5">
            {stats.series.map((day) => (
              <div
                key={day.date}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                title={`${day.label}: ${formatPrice(day.revenue)} · ${day.orders} orders`}
              >
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={`w-full rounded-t-md transition-colors ${
                      day.revenue > 0 ? "bg-forest/25 group-hover:bg-forest" : "bg-sand"
                    }`}
                    style={{ height: day.revenue > 0 ? `${Math.max(8, (day.revenue / max) * 100)}%` : "3px" }}
                  />
                </div>
                <span className="text-[0.58rem] text-muted">{day.label.split(" ")[0]}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Top products
          </h2>
          {stats.topProducts.length === 0 ? (
            <p className="mt-4 text-[0.8rem] leading-relaxed text-muted">
              No sales yet. Once orders arrive they will be ranked here by revenue.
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
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-4">
        <Card className="col-span-2 overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Recent orders
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("orders")}
              className="inline-flex items-center gap-1 text-[0.76rem] text-forest hover:text-clay"
            >
              All orders <ArrowUpRight className="size-3.5" />
            </button>
          </div>

          {stats.recentOrders.length === 0 ? (
            <p className="px-5 py-10 text-center text-[0.82rem] text-muted">
              No orders yet. When a customer checks out on the website, the order appears here.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.recentOrders.map((order) => (
                <li key={order.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.82rem] font-medium text-ink">{order.customerName}</p>
                    <p className="text-[0.68rem] text-muted">
                      {order.reference} · {order.city}
                    </p>
                  </div>
                  <StatusPill status={order.status} />
                  <span className="w-20 text-right text-[0.78rem] text-forest">
                    {order.subtotal === 0 && order.quoteCount > 0 ? "Quote" : formatPrice(order.subtotal)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Low stock
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("products")}
              className="text-[0.72rem] text-forest hover:text-clay"
            >
              Products
            </button>
          </div>
          {stats.lowStock.length === 0 ? (
            <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">
              Nothing running low. Set a stock count on products to get alerts when they reach 5 or fewer.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {stats.lowStock.map((item) => (
                <li key={item.slug} className="flex items-center justify-between gap-2">
                  <span className="truncate text-[0.8rem] text-ink">{item.name}</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.66rem] ${
                      item.inStock
                        ? "border-clay/25 bg-blush/40 text-clay"
                        : "border-line bg-shell text-muted"
                    }`}
                  >
                    {!item.inStock && <TriangleAlert className="size-3" />}
                    {item.inStock ? `${item.stock} left` : "Out"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex items-center gap-2 border-t border-line pt-4 text-[0.7rem] text-muted">
            <Boxes className="size-3.5" aria-hidden />
            Stock changes sync to the website automatically.
          </div>
        </Card>
      </div>
    </div>
  );
}
