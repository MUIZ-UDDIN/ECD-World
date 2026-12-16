import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ExportLink } from "@/components/owner/ui";
import { formatDateTime } from "@/lib/owner-format";
import { getOwnerActivity } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

const ACTION_STYLES: Record<string, string> = {
  "product.created": "bg-moss/15 text-pine border-moss/30",
  "product.updated": "bg-forest/8 text-forest border-forest/15",
  "product.deleted": "bg-blush/40 text-clay border-clay/25",
  "order.created": "bg-clay/10 text-clay border-clay/20",
  "order.updated": "bg-shell text-forest border-line",
};

const ACTION_LABELS: Record<string, string> = {
  "product.created": "Added",
  "product.updated": "Edited",
  "product.deleted": "Deleted",
  "order.created": "Order",
  "order.updated": "Order",
};

export default async function OwnerActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const data = await getOwnerActivity({ page, pageSize: 30 });
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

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
            Everything the product manager changed from the desktop app, plus orders placed on the
            website — newest first.
          </p>
        </div>
        <ExportLink href="/api/owner/export?type=activity" />
      </div>

      {data.items.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">Nothing logged yet</p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">
            When a worker adds or edits a product, changes stock or updates an order, it shows up
            here.
          </p>
        </div>
      ) : (
        <ul className="mt-5 overflow-hidden rounded-2xl border border-line bg-white/70">
          {data.items.map((entry) => (
            <li key={entry.id} className="flex gap-3 border-b border-line px-4 py-3 last:border-b-0 sm:px-5">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-shell text-[0.58rem] font-semibold text-forest uppercase">
                {entry.worker.slice(0, 2)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[0.82rem] leading-snug text-ink">{entry.summary}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="text-[0.68rem] font-medium text-forest">{entry.worker}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[0.6rem] font-medium ${
                      ACTION_STYLES[entry.action] ?? "border-line bg-shell text-muted"
                    }`}
                  >
                    {ACTION_LABELS[entry.action] ?? entry.action}
                  </span>
                  <span className="text-[0.66rem] text-muted">{formatDateTime(entry.createdAt)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <div className="mt-5 flex items-center justify-between">
          <p className="text-[0.74rem] text-muted">
            Page {data.page} of {pages}
          </p>
          <div className="flex items-center gap-2">
            <Link
              href={data.page <= 2 ? "/owner/activity" : `/owner/activity?page=${data.page - 1}`}
              aria-disabled={data.page <= 1}
              className={`inline-flex items-center gap-1 rounded-full border border-line bg-white/70 px-3.5 py-1.5 text-[0.76rem] font-medium ${
                data.page <= 1 ? "pointer-events-none opacity-40" : "text-forest hover:bg-shell"
              }`}
            >
              <ChevronLeft className="size-3.5" /> Newer
            </Link>
            <Link
              href={`/owner/activity?page=${Math.min(pages, data.page + 1)}`}
              aria-disabled={data.page >= pages}
              className={`inline-flex items-center gap-1 rounded-full border border-line bg-white/70 px-3.5 py-1.5 text-[0.76rem] font-medium ${
                data.page >= pages ? "pointer-events-none opacity-40" : "text-forest hover:bg-shell"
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
