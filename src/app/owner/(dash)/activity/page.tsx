import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ActivityFilter } from "@/components/owner/activity-filter";
import { ActivityManager } from "@/components/owner/activity-manager";
import { ExportLink, PaymentPill } from "@/components/owner/ui";
import { formatDateTime, formatPrice } from "@/lib/owner-format";
import {
  ACTIVITY_FILTERS,
  getOwnerActivity,
  getOwnerDashboard,
  parseActivityFilter,
  parseRangeSelection,
} from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

export default async function OwnerActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; filter?: string }>;
}) {
  const params = await searchParams;
  const filter = parseActivityFilter(params.filter);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const [data, insights] = await Promise.all([
    getOwnerActivity({ page, pageSize: 30, filter }),
    getOwnerDashboard(parseRangeSelection({ range: "30d" })),
  ]);

  const activeLabel =
    ACTIVITY_FILTERS.find((item) => item.key === filter)?.label ?? "All activity";
  const exportHref = `/api/owner/export?type=activity${
    filter === "all" ? "" : `&filter=${filter}`
  }`;

  const href = (target: number) => {
    const query = new URLSearchParams();
    if (filter !== "all") query.set("filter", filter);
    if (target > 1) query.set("page", String(target));
    const qs = query.toString();
    return `/owner/activity${qs ? `?${qs}` : ""}`;
  };

  const items = data.items.map((item) => ({
    id: item.id,
    worker: item.worker,
    action: item.action,
    summary: item.summary,
    read: item.read,
    when: formatDateTime(item.createdAt),
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            Audit trail
          </p>
          <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Activity
          </h1>
          <p className="mt-1.5 max-w-xl text-[0.84rem] text-muted">
            Everything the product manager changed from the desktop app, plus orders and payments
            from the website — newest first.
          </p>
        </div>
        <ExportLink href={exportHref} />
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Payment methods · last 30 days
          </h2>
          {insights.payments.length === 0 ? (
            <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">
              No sales in last 30 days. Once orders come in you&apos;ll see how much was paid by
              cash, card and online transfer.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {insights.payments.map((payment) => (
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

        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Top products · last 30 days
            </h2>
            <Link href="/owner" className="text-[0.7rem] text-forest hover:text-clay">
              Overview
            </Link>
          </div>
          {insights.topProducts.length === 0 ? (
            <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">
              No sales in last 30 days. Top-selling products will show up here once orders arrive.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {insights.topProducts.slice(0, 4).map((product, index) => (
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
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Low stock
            </h2>
            <Link href="/owner/stock" className="text-[0.7rem] text-forest hover:text-clay">
              Stock
            </Link>
          </div>
          {insights.lowStock.length === 0 ? (
            <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">
              Nothing running low. Products with 5 or fewer in stock appear here.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {insights.lowStock.slice(0, 4).map((product) => (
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

      <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            Activity log
          </p>
          <p className="mt-1 text-[0.82rem] text-muted">
            {data.total} {data.total === 1 ? "entry" : "entries"}
            {filter !== "all" ? ` · ${activeLabel}` : ""}
          </p>
        </div>
      </div>

      <div className="mt-3 sm:hidden">
        <ActivityFilter active={filter} options={ACTIVITY_FILTERS} />
      </div>

      <div className="mt-3 hidden flex-wrap gap-1.5 sm:flex">
        {ACTIVITY_FILTERS.map((option) => {
          const active = option.key === filter;
          return (
            <Link
              key={option.key}
              href={option.key === "all" ? "/owner/activity" : `/owner/activity?filter=${option.key}`}
              aria-current={active ? "true" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-[0.76rem] font-medium transition-colors ${
                active
                  ? "border-forest bg-forest text-cream"
                  : "border-line bg-white/70 text-forest hover:border-forest/30"
              }`}
            >
              {option.label}
            </Link>
          );
        })}
      </div>

      {data.total === 0 && filter === "all" ? (
        <div className="mt-4 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">Nothing logged yet</p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">
            When a worker adds or edits a product, changes stock or updates an order, it shows up
            here.
          </p>
        </div>
      ) : (
        <ActivityManager
          items={items}
          filter={filter}
          filterLabel={activeLabel}
          total={data.total}
        />
      )}

      {data.pages > 1 && (
        <div className="mt-5 flex items-center justify-between">
          <p className="text-[0.74rem] text-muted">
            Page {data.page} of {data.pages}
          </p>
          <div className="flex items-center gap-2">
            <Link
              href={href(data.page - 1)}
              aria-disabled={data.page <= 1}
              className={`inline-flex items-center gap-1 rounded-full border border-line bg-white/70 px-3.5 py-1.5 text-[0.76rem] font-medium ${
                data.page <= 1
                  ? "pointer-events-none opacity-40"
                  : "text-forest hover:bg-shell"
              }`}
            >
              <ChevronLeft className="size-3.5" /> Newer
            </Link>
            <Link
              href={href(data.page + 1)}
              aria-disabled={data.page >= data.pages}
              className={`inline-flex items-center gap-1 rounded-full border border-line bg-white/70 px-3.5 py-1.5 text-[0.76rem] font-medium ${
                data.page >= data.pages
                  ? "pointer-events-none opacity-40"
                  : "text-forest hover:bg-shell"
              }`}
            >
              Older <ChevronRight className="size-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
