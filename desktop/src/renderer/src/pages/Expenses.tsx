import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Receipt, Trash2 } from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
} from "../../../shared/types";
import { Button, Card, Field, Input, PageHeader, Select, Spinner } from "../components/ui";
import { formatDateTime, formatPrice } from "../lib/format";

function isSameDay(iso: string, date: Date) {
  const value = new Date(iso);
  return (
    value.getFullYear() === date.getFullYear() &&
    value.getMonth() === date.getMonth() &&
    value.getDate() === date.getDate()
  );
}

export default function Expenses({
  refreshKey,
  onChanged,
  onToast,
  onSync,
}: {
  refreshKey: number;
  onChanged: () => void;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<ExpenseCategory>(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const list = await window.ecd.expenses.list();
    setExpenses(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const totals = useMemo(() => {
    const now = new Date();
    let today = 0;
    let todayCount = 0;
    let month = 0;
    let monthCount = 0;
    let pending = 0;
    for (const expense of expenses) {
      const date = new Date(expense.createdAt);
      if (isSameDay(expense.createdAt, now)) {
        today += expense.amount;
        todayCount += 1;
      }
      if (date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()) {
        month += expense.amount;
        monthCount += 1;
      }
      if (expense.pending) pending += 1;
    }
    return { today, todayCount, month, monthCount, pending };
  }, [expenses]);

  const submit = async () => {
    setError(null);
    const parsed = Number.parseInt(amount.replace(/[^\d]/g, ""), 10) || 0;
    if (parsed <= 0) {
      setError("Enter an amount above zero.");
      return;
    }
    setBusy(true);
    try {
      const result = await window.ecd.expenses.create({
        category,
        amount: parsed,
        description,
      });
      if (!result.ok) {
        setError(result.error ?? "Could not save the expense.");
        return;
      }
      setAmount("");
      setDescription("");
      await load();
      onToast(`Expense recorded · ${formatPrice(parsed)}`);
      onChanged();
      onSync();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Money out"
        title="Shop expenses"
        description="Tea and food for workers, transport, bills, packaging or what the owner takes home. Every entry is subtracted from profit on the owner's dashboard."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Today · {totals.todayCount} {totals.todayCount === 1 ? "entry" : "entries"}
          </p>
          <p className="mt-2 font-display text-2xl text-forest">{formatPrice(totals.today)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            This month · {totals.monthCount} {totals.monthCount === 1 ? "entry" : "entries"}
          </p>
          <p className="mt-2 font-display text-2xl text-forest">{formatPrice(totals.month)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Waiting to sync
          </p>
          <p className="mt-2 font-display text-2xl text-forest">{totals.pending}</p>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit p-5">
          <div className="flex items-center gap-2">
            <Receipt className="size-4 text-clay" aria-hidden />
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Add expense
            </h2>
          </div>

          <Field label="Category" className="mt-4">
            <Select
              value={category}
              onChange={(event) => setCategory(event.target.value as ExpenseCategory)}
            >
              {EXPENSE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Amount (PKR)" className="mt-3">
            <Input
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, "").slice(0, 7))}
              placeholder="e.g. 450"
            />
          </Field>

          <Field label="What was it for?" className="mt-3">
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={300}
              placeholder="e.g. 4 cups of tea & samosas · owner took 5 kg rice"
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
            />
          </Field>

          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
              {error}
            </p>
          )}

          <Button onClick={() => void submit()} disabled={busy} className="mt-4 w-full" size="lg">
            {busy && <Spinner />}
            Save expense
          </Button>
          <p className="mt-2 text-center text-[0.68rem] text-muted">
            Saved on this PC and synced to the owner dashboard automatically.
          </p>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Recent expenses
            </h2>
            <span className="text-[0.72rem] text-muted">{expenses.length} total</span>
          </div>
          {loading ? (
            <p className="px-5 py-10 text-center text-[0.82rem] text-muted">Loading expenses…</p>
          ) : expenses.length === 0 ? (
            <p className="px-5 py-12 text-center text-[0.82rem] leading-relaxed text-muted">
              No expenses recorded yet. Add the first one on the left — or the owner can add them on
              the website dashboard.
            </p>
          ) : (
            <ul className="max-h-[34rem] divide-y divide-line overflow-y-auto">
              {expenses.map((expense) => (
                <li key={expense.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-shell text-forest">
                    <Receipt className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-clay/25 bg-cream px-2 py-0.5 text-[0.64rem] font-medium text-clay">
                        {expense.category}
                      </span>
                      {expense.pending ? (
                        <span className="rounded-full border border-line bg-shell px-2 py-0.5 text-[0.62rem] text-muted">
                          Waiting to sync
                        </span>
                      ) : (
                        <CheckCircle2 className="size-3.5 text-moss" aria-hidden />
                      )}
                      <span className="text-[0.68rem] text-muted">
                        {expense.worker} · {formatDateTime(expense.createdAt)}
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
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center gap-2 border-t border-line bg-shell/35 px-5 py-3 text-[0.7rem] text-muted">
            <Trash2 className="size-3.5" aria-hidden />
            Expenses can be deleted by the owner from the website dashboard.
          </div>
        </Card>
      </div>
    </div>
  );
}
