import { Receipt, Trash2 } from "lucide-react";
import { OwnerPager } from "@/components/owner/pager";
import { ExportLink } from "@/components/owner/ui";
import {
  ownerAddExpenseAction,
  ownerDeleteExpenseAction,
} from "@/lib/owner-actions";
import { formatDateTime, formatPrice } from "@/lib/owner-format";
import {
  getOwnerExpenses,
  parseRangeSelection,
  RANGE_OPTIONS,
} from "@/lib/owner-stats";
import { EXPENSE_CATEGORIES } from "@/lib/ledger";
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
  }>;
}) {
  const params = await searchParams;
  const selection = parseRangeSelection(params);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const data = await getOwnerExpenses({ selection, page, pageSize: 25 });

  const rangeQuery = (key: string) =>
    key === "30d" ? "/owner/expenses" : `/owner/expenses?range=${key}`;
  const href = (target: number) => {
    const query = new URLSearchParams();
    if (selection.key === "custom" && selection.from && selection.to) {
      query.set("from", selection.from);
      query.set("to", selection.to);
    } else {
      query.set("range", selection.key);
    }
    if (target > 1) query.set("page", String(target));
    return `/owner/expenses?${query.toString()}`;
  };
  const exportParams = new URLSearchParams({ type: "expenses" });
  if (selection.key === "custom" && selection.from && selection.to) {
    exportParams.set("from", selection.from);
    exportParams.set("to", selection.to);
  } else {
    exportParams.set("range", selection.key);
  }
  const biggest = data.byCategory[0];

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
          <p className="mt-1.5 max-w-xl text-[0.84rem] text-muted">
            Tea and food for the workers, transport, bills, packaging and whatever the owner takes
            home from the shop. Expenses are subtracted from profit on the Overview.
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
              href={rangeQuery(option.key)}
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

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Total spent
            </p>
            <Receipt className="size-4 text-clay" aria-hidden />
          </div>
          <p className="mt-2.5 font-display text-[1.75rem] leading-none text-forest">
            {formatPrice(data.totalAmount)}
          </p>
          <p className="mt-2 text-[0.7rem] text-muted">
            {data.total} {data.total === 1 ? "entry" : "entries"} · {selection.label.toLowerCase()}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Biggest category
          </p>
          <p className="mt-2.5 font-display text-[1.75rem] leading-none text-forest">
            {biggest ? formatPrice(biggest.amount) : formatPrice(0)}
          </p>
          <p className="mt-2 text-[0.7rem] text-muted">
            {biggest
              ? `${biggest.category} · ${biggest.count} ${biggest.count === 1 ? "entry" : "entries"}`
              : "No expenses in this range"}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Add an expense
          </p>
          <form action={ownerAddExpenseAction} className="mt-2.5 grid gap-2">
            <div className="grid grid-cols-2 gap-2">
              <select
                name="category"
                required
                defaultValue={EXPENSE_CATEGORIES[0]}
                aria-label="Expense category"
                className="w-full rounded-xl border border-line bg-white/80 px-2.5 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              <input
                name="amount"
                inputMode="numeric"
                required
                placeholder="Amount (PKR)"
                aria-label="Amount in PKR"
                className="w-full rounded-xl border border-line bg-white/80 px-2.5 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <input
                name="description"
                maxLength={300}
                placeholder="Note (e.g. 4 cups of tea, owner took rice)"
                aria-label="Expense note"
                className="min-w-0 flex-1 rounded-xl border border-line bg-white/80 px-2.5 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-full bg-forest px-3.5 py-2 text-[0.74rem] font-medium text-cream transition-colors hover:bg-pine"
              >
                Add
              </button>
            </div>
          </form>
        </div>
      </div>

      {data.byCategory.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {data.byCategory.map((row) => (
            <span
              key={row.category}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/70 px-3 py-1.5 text-[0.74rem] text-forest"
            >
              {row.category}
              <span className="font-medium">{formatPrice(row.amount)}</span>
              <span className="text-[0.64rem] text-muted">· {row.count}</span>
            </span>
          ))}
        </div>
      )}

      {data.items.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">No expenses in this period</p>
          <p className="mx-auto mt-2 max-w-md text-[0.82rem] leading-relaxed text-muted">
            Add one above, or record it from the Expenses page in the desktop app — worker entries
            show who spent it.
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-2.5">
          {data.items.map((expense) => (
            <li
              key={expense.id}
              className="flex items-center gap-3 rounded-2xl border border-line bg-white/70 p-3.5 sm:p-4"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-shell text-forest">
                <Receipt className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-clay/25 bg-cream px-2 py-0.5 text-[0.64rem] font-medium text-clay">
                    {expense.category}
                  </span>
                  <span className="text-[0.7rem] text-muted">
                    {expense.worker || "Shop"} · {formatDateTime(expense.createdAt)}
                  </span>
                </div>
                {expense.description && (
                  <p className="mt-1 text-[0.82rem] leading-snug break-words text-ink">
                    {expense.description}
                  </p>
                )}
              </div>
              <p className="shrink-0 font-display text-lg text-forest">
                {formatPrice(expense.amount)}
              </p>
              <form action={ownerDeleteExpenseAction}>
                <input type="hidden" name="id" value={expense.id} />
                <button
                  type="submit"
                  aria-label={`Delete expense ${expense.category} ${expense.amount}`}
                  className="rounded-full p-2 text-muted transition-colors hover:bg-blush/50 hover:text-clay"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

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
