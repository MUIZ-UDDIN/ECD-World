/** Expense categories offered by the desktop app and owner dashboard. */
export const EXPENSE_CATEGORIES = [
  "Tea & food",
  "Transport",
  "Bills & rent",
  "Packaging & supplies",
  "Owner withdrawal",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** Payment methods accepted when a credit customer settles their balance. */
export const CREDIT_PAYMENT_METHODS = ["Cash", "Card", "Online transfer", "Bank transfer"] as const;

export function parseExpenseCategory(value: unknown): ExpenseCategory | null {
  const text = String(value ?? "").trim();
  return (EXPENSE_CATEGORIES as readonly string[]).includes(text)
    ? (text as ExpenseCategory)
    : null;
}

export function parseCreditPaymentMethod(value: unknown) {
  const text = String(value ?? "").trim();
  return (CREDIT_PAYMENT_METHODS as readonly string[]).includes(text) ? text : null;
}

/** Whole rupees, clamped to a safe ceiling (PKR 9,999,999). */
export function parseRupees(value: unknown, max = 9_999_999) {
  const parsed = Number.parseInt(String(value ?? "").replace(/[^\d]/g, ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.min(parsed, max);
}
