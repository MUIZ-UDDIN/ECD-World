import type { ExpenseCategoryRow } from "@/lib/expense-categories";
import type { RangeSelection } from "@/lib/owner-stats";
import {
  ownerAddExpenseAction,
  ownerAddExpenseCategoryAction,
  ownerDeleteExpenseAction,
  ownerRemoveExpenseCategoryAction,
} from "@/lib/owner-actions";
import { formatDateTime, formatPrice } from "@/lib/owner-format";
import { cn } from "@/lib/utils";
import { Receipt, Trash2 } from "lucide-react";

type ExpenseData = {
  items: {
    id: string;
    category: string;
    description: string;
    amount: number;
    worker: string;
    createdAt: Date;
  }[];
  total: number;
  totalAmount: number;
  byCategory: { category: string; amount: number; count: number }[];
};

export function OwnerExpensesPanel({
  data,
  categories,
  selection,
  standalone = false,
}: {
  data: ExpenseData;
  categories: ExpenseCategoryRow[];
  selection: RangeSelection;
  standalone?: boolean;
}) {
  const categoryNames = categories.map((category) => category.name);
  return (
    <section
      id="expenses"
      className={cn(
        "flex flex-col",
        !standalone && "rounded-2xl border border-line bg-white/70 p-4 sm:p-5",
      )}
    >
      {!standalone && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[0.62rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Money out · {selection.label}
            </p>
            <h2 className="mt-0.5 font-display text-xl leading-tight text-forest">Shop expenses</h2>
          </div>
          <div className="text-right">
            <p className="font-display text-xl leading-none text-forest">
              {formatPrice(data.totalAmount)}
            </p>
            <p className="mt-1 text-[0.66rem] text-muted">
              {data.total} {data.total === 1 ? "entry" : "entries"}
            </p>
          </div>
        </div>
      )}

      {data.byCategory.length > 0 && (
        <div className={cn("flex flex-wrap gap-1.5", !standalone && "mt-3")}>
          {data.byCategory.map((row) => (
            <span
              key={row.category}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-cream/50 px-2.5 py-1 text-[0.68rem] text-forest"
            >
              {row.category}
              <span className="font-medium">{formatPrice(row.amount)}</span>
              <span className="text-[0.6rem] text-muted">· {row.count}</span>
            </span>
          ))}
        </div>
      )}

      <form
        action={ownerAddExpenseAction}
        className="mt-3 rounded-xl border border-line bg-white/70 p-2.5"
      >
        <p className="flex items-center gap-1.5 text-[0.66rem] font-semibold tracking-[0.12em] text-muted uppercase">
          <Receipt className="size-3.5 text-clay" aria-hidden /> Add expense
        </p>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-[9rem_7rem_1fr_auto]">
          <select
            name="category"
            required
            defaultValue={categoryNames[0] ?? ""}
            aria-label="Expense category"
            className="w-full rounded-lg border border-line bg-white px-2 py-1.5 text-[0.74rem] text-ink focus:border-forest focus:outline-none"
          >
            {categoryNames.map((category) => (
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
            aria-label="Expense amount"
            className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[0.74rem] text-ink focus:border-forest focus:outline-none"
          />
          <input
            name="description"
            maxLength={300}
            placeholder="Note (4 cups of tea, bills, owner took rice…)"
            aria-label="Expense note"
            className="min-w-0 w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[0.74rem] text-ink focus:border-forest focus:outline-none"
          />
          <button
            type="submit"
            className="cursor-pointer rounded-full bg-forest px-3.5 py-1.5 text-[0.72rem] font-medium text-cream transition-colors hover:bg-pine"
          >
            Add
          </button>
        </div>
      </form>

      <details className="mt-2.5 rounded-xl border border-line bg-cream/40 px-3 py-2">
        <summary className="cursor-pointer text-[0.7rem] font-medium text-forest">
          Manage categories · {categoryNames.length}
        </summary>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {categories.map((category) => (
            <form
              key={category.name}
              action={ownerRemoveExpenseCategoryAction}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2 py-0.5 text-[0.68rem] text-ink"
            >
              <input type="hidden" name="name" value={category.name} />
              <span>{category.name}</span>
              <button
                type="submit"
                aria-label={`Remove expense category ${category.name}`}
                title="Remove category (past expenses keep their label)"
                className="cursor-pointer rounded-full p-0.5 text-muted transition-colors hover:bg-blush/50 hover:text-clay"
              >
                ×
              </button>
            </form>
          ))}
        </div>
        <form action={ownerAddExpenseCategoryAction} className="mt-2 flex gap-1.5">
          <input
            name="name"
            required
            maxLength={40}
            placeholder="New expense category…"
            aria-label="New expense category"
            className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[0.74rem] text-ink focus:border-forest focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 cursor-pointer rounded-full border border-line bg-white px-3 py-1.5 text-[0.7rem] font-medium text-forest transition-colors hover:border-forest/30"
          >
            Add category
          </button>
        </form>
      </details>

      {data.items.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-8 text-center text-[0.78rem] leading-relaxed text-muted">
          No expenses in this period. Add one above, or record it from the desktop Expenses page.
        </p>
      ) : (
        <ul
          className={cn(
            "mt-3 space-y-2",
            !standalone && "max-h-[28rem] overflow-y-auto pr-1",
          )}
        >
          {data.items.map((expense) => (
            <li
              key={expense.id}
              className="flex items-start gap-2.5 rounded-xl border border-line bg-cream/40 px-3 py-2.5"
            >
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-shell text-forest">
                <Receipt className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-clay/25 bg-cream px-2 py-0.5 text-[0.62rem] font-medium text-clay">
                    {expense.category}
                  </span>
                  <span className="text-[0.66rem] text-muted">
                    {expense.worker || "Shop"} · {formatDateTime(expense.createdAt)}
                  </span>
                </div>
                {expense.description && (
                  <p className="mt-0.5 text-[0.76rem] leading-snug break-words text-ink">
                    {expense.description}
                  </p>
                )}
              </div>
              <p className="shrink-0 font-display text-base text-forest">
                {formatPrice(expense.amount)}
              </p>
              <form action={ownerDeleteExpenseAction}>
                <input type="hidden" name="id" value={expense.id} />
                <button
                  type="submit"
                  aria-label={`Delete expense ${expense.category} ${expense.amount}`}
                  className="cursor-pointer rounded-full p-1.5 text-muted transition-colors hover:bg-blush/50 hover:text-clay"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
