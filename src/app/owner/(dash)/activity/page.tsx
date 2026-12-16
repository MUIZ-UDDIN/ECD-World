import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ActivityFilter } from "@/components/owner/activity-filter";
import { ActivityManager } from "@/components/owner/activity-manager";
import { ExportLink } from "@/components/owner/ui";
import { formatDateTime } from "@/lib/owner-format";
import {
  ACTIVITY_FILTERS,
  getOwnerActivity,
  parseActivityFilter,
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
  const data = await getOwnerActivity({ page, pageSize: 30, filter });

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
            Everything the product manager changed from the desktop app, plus website orders and
            shop sales — newest first.
          </p>
        </div>
        <ExportLink href={exportHref} />
      </div>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
        <p className="text-[0.82rem] text-muted">
          {data.total} {data.total === 1 ? "entry" : "entries"}
          {filter !== "all" ? ` · ${activeLabel}` : ""}
        </p>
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
            When a worker adds or edits a product, changes stock, updates an order or records a shop
            sale, it shows up here.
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
