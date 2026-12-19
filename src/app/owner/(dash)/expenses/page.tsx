import { Search } from "lucide-react";
import { OwnerExpensesPanel } from "@/components/owner/owner-expenses-panel";
import { OwnerPager } from "@/components/owner/pager";
import { ExportLink } from "@/components/owner/ui";
import { getExpenseCategories } from "@/lib/expense-categories";
import { formatPrice } from "@/lib/owner-format";
import {
  getOwnerExpenses,
  parseRangeSelection,
  RANGE_OPTIONS,
} from "@/lib/owner-stats";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OwnerExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string;
    from?: string;
    to?: string;
    page?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;
  const selection = parseRangeSelection(params);
  const q = (params.q ?? "").trim();
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const [data, categories] = await Promise.all([
    getOwnerExpenses({ selection, page, pageSize: 20, q }),
    getExpenseCategories(),
  ]);

  const queryFor = (overrides: { range?: string; page?: number } = {}) => {
    const query = new URLSearchParams();
    const rangeKey = overrides.range ?? selection.key;
    if (rangeKey === "custom" && selection.from && selection.to) {
      query.set("from", selection.from);
      query.set("to", selection.to);
    } else if (rangeKey !== "custom") {
      query.set("range", rangeKey);
    }
    if (q) query.set("q", q);
    if (overrides.page && overrides.page > 1) query.set("page", String(overrides.page));
    const qs = query.toString();
    return `/owner/expenses${qs ? `?${qs}` : ""}`;
  };

  const href = (target: number) => queryFor({ page: target });

  const exportParams = new URLSearchParams({ type: "expenses" });
  if (selection.key === "custom" && selection.from && selection.to) {
    exportParams.set("from", selection.from);
    exportParams.set("to", selection.to);
  } else {
    exportParams.set("range", selection.key);
  }
  if (q) exportParams.set("q", q);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            Money out
          </p>
          <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Expenses
          </h1>
          <p className="mt-1.5 max-w-2xl text-[0.84rem] text-muted">
            {data.total} {data.total === 1 ? "entry" : "entries"} ·{" "}
            <span className="font-medium text-forest">{formatPrice(data.totalAmount)}</span> in{" "}
            {selection.label.toLowerCase()}
            {q ? ` matching “${q}”` : ""}. Tea/food, transport, bills, packaging or owner
            withdrawals — subtracted from net profit on Overview.
          </p>
        </div>
        <ExportLink href={`/api/owner/export?${exportParams.toString()}`} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Date range">
        {RANGE_OPTIONS.map((option) => {
          const active = option.key === selection.key;
          return (
            <a
              key={option.key}
              href={queryFor({ range: option.key })}
              aria-current={active ? "true" : undefined}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-[0.76rem] font-medium transition-colors",
                active
                  ? "border-forest bg-forest text-cream"
                  : "border-line bg-white/70 text-forest hover:border-forest/30",
              )}
            >
              <span className="sm:hidden">{option.short}</span>
              <span className="hidden sm:inline">{option.label}</span>
            </a>
          );
        })}
        {selection.key === "custom" && (
          <span className="rounded-full border border-forest/30 bg-white px-3.5 py-1.5 text-[0.76rem] font-medium text-forest">
            {selection.label}
          </span>
        )}
      </div>

      <form action="/owner/expenses" className="mt-4 flex gap-2">
        {selection.key === "custom" && selection.from && selection.to ? (
          <>
            <input type="hidden" name="from" value={selection.from} />
            <input type="hidden" name="to" value={selection.to} />
          </>
        ) : (
          <input type="hidden" name="range" value={selection.key} />
        )}
        <label className="relative flex-1">
          <span className="sr-only">Search expenses</span>
          <Search
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search by category, note or worker…"
            className="w-full rounded-full border border-line bg-white/70 py-2.5 pr-4 pl-10 text-[0.84rem] focus:border-forest focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-forest hover:border-forest/30"
        >
          Search
        </button>
        {q && (
          <a
            href={queryFor({})}
            className="inline-flex items-center rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-muted hover:border-forest/30 hover:text-forest"
          >
            Clear
          </a>
        )}
      </form>

      <div className="mt-5">
        <OwnerExpensesPanel
          data={data}
          categories={categories}
          selection={selection}
          standalone
        />
      </div>

      <OwnerPager
        page={data.page}
        pages={data.pages}
        total={data.total}
        pageSize={data.pageSize}
        href={href}
      />
    </div>
  );
}
