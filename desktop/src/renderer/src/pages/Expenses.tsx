import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Receipt, Trash2 } from "lucide-react";
import type { Expense } from "../../../shared/types";
import { Button, Card, Input, PageHeader, Spinner } from "../components/ui";
import { ExpenseCategoryPicker } from "../components/ExpenseCategoryPicker";
import { LiveSearch, type LiveSearchSuggestion } from "../components/LiveSearch";
import { cn, formatDateTime, formatPrice } from "../lib/format";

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
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");

  const load = useCallback(async () => {
    const [expenseList, categoryList] = await Promise.all([
      window.ecd.expenses.list(),
      window.ecd.expenses.categories(),
    ]);
    setExpenses(expenseList);
    setCategories(categoryList);
    setCategory((current) =>
      current && categoryList.includes(current) ? current : categoryList[0] ?? "",
    );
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

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const expense of expenses) {
      map.set(expense.category, (map.get(expense.category) ?? 0) + 1);
    }
    return map;
  }, [expenses]);

  const filtered = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return expenses.filter((expense) => {
      if (filterCategory !== "all" && expense.category !== filterCategory) return false;
      if (words.length === 0) return true;
      const haystack = [
        expense.category,
        expense.description,
        expense.worker,
        String(expense.amount),
        formatDateTime(expense.createdAt),
      ]
        .join(" ")
        .toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [expenses, filterCategory, search]);

  const searchSuggestions = useMemo<LiveSearchSuggestion[]>(() => {
    const list: LiveSearchSuggestion[] = [];
    const seen = new Set<string>();
    const push = (label: string, hint: string, value: string) => {
      const key = value.trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({ label, hint, value });
    };
    for (const name of categories) push(name, "Expense category", name);
    for (const expense of expenses) {
      if (expense.description) {
        push(
          expense.description,
          [expense.category, expense.worker || "Shop", formatPrice(expense.amount)].join(" · "),
          expense.description,
        );
      }
      if (expense.worker && expense.worker !== "Shop") {
        push(expense.worker, "Recorded by", expense.worker);
      }
    }
    return list;
  }, [categories, expenses]);

  const submit = async () => {
    setError(null);
    const parsed = Number.parseInt(amount.replace(/[^\d]/g, ""), 10) || 0;
    if (parsed <= 0) {
      setError("Enter an amount above zero.");
      return;
    }
    if (!category) {
      setError("Pick a category first.");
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

  const handleCategoryAdded = (name: string) => {
    onToast(`Expense category “${name}” added — syncing.`);
    onChanged();
    onSync();
    void load();
  };

  const handleCategoryRemoved = (name: string) => {
    if (filterCategory === name) setFilterCategory("all");
    onToast(`Expense category “${name}” removed — past expenses keep their label.`);
    onChanged();
    onSync();
    void load();
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Money out"
        title="Shop expenses"
        description="Tea and food for workers, transport, bills, packaging or what the owner takes home. Pick or manage categories from the category dropdown and search past expenses."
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

      <Card className="mt-5 p-5">
        <div className="flex items-center gap-2">
          <Receipt className="size-4 text-clay" aria-hidden />
          <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Add expense
          </h2>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-[14rem_9rem_1fr_auto] md:items-end">
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[0.72rem] font-medium text-forest">Category</span>
            <ExpenseCategoryPicker
              categories={categories}
              value={category}
              onChange={setCategory}
              counts={categoryCounts}
              onAdded={handleCategoryAdded}
              onRemoved={handleCategoryRemoved}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[0.72rem] font-medium text-forest">
              Amount (PKR)
            </span>
            <Input
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, "").slice(0, 7))}
              placeholder="e.g. 450"
            />
          </label>

          <label className="block min-w-0">
            <span className="mb-1.5 block text-[0.72rem] font-medium text-forest">
              What was it for?
            </span>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={300}
              placeholder="e.g. 4 cups of tea & samosas · owner took 5 kg rice"
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
            />
          </label>

          <Button
            onClick={() => void submit()}
            disabled={busy}
            size="md"
            className="h-[42px] w-full md:w-auto"
          >
            {busy && <Spinner />}
            Save expense
          </Button>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
            {error}
          </p>
        )}
      </Card>

      <Card className="mt-5 overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Expenses · {filtered.length} of {expenses.length}
            </h2>
            <LiveSearch
              className="w-64 max-w-full"
              value={search}
              onChange={setSearch}
              suggestions={searchSuggestions}
              placeholder="Search expenses…"
              inputClassName="py-1.5 pr-8 pl-8 text-[0.78rem]"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCategory("all")}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[0.68rem] font-medium transition-colors",
                filterCategory === "all"
                  ? "border-forest bg-forest text-cream"
                  : "border-line bg-white/70 text-forest hover:border-forest/30",
              )}
            >
              All · {expenses.length}
            </button>
            {categories.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setFilterCategory(name)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[0.68rem] font-medium transition-colors",
                  filterCategory === name
                    ? "border-forest bg-forest text-cream"
                    : "border-line bg-white/70 text-forest hover:border-forest/30",
                )}
              >
                {name} · {categoryCounts.get(name) ?? 0}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <p className="px-5 py-10 text-center text-[0.82rem] text-muted">Loading expenses…</p>
        ) : expenses.length === 0 ? (
          <p className="px-5 py-12 text-center text-[0.82rem] leading-relaxed text-muted">
            No expenses recorded yet. Add the first one above.
          </p>
        ) : filtered.length === 0 ? (
          <p className="px-5 py-12 text-center text-[0.82rem] leading-relaxed text-muted">
            No expenses match that search or category.
          </p>
        ) : (
          <ul className="max-h-[34rem] divide-y divide-line overflow-y-auto">
            {filtered.map((expense) => (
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
          Individual expenses can be deleted by the owner from the website dashboard.
        </div>
      </Card>
    </div>
  );
}
