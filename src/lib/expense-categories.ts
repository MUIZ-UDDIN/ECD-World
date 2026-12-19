import "server-only";

import { prisma } from "@/lib/db";
import { EXPENSE_CATEGORIES } from "@/lib/ledger";

export type ExpenseCategoryRow = { name: string; position: number };

/** Make sure the six default categories exist before reading/writing expenses. */
export async function ensureExpenseCategories() {
  const count = await prisma.expenseCategory.count();
  if (count > 0) return;
  await prisma.expenseCategory
    .createMany({
      data: EXPENSE_CATEGORIES.map((name, index) => ({ name, position: index + 1 })),
      skipDuplicates: true,
    })
    .catch(() => undefined);
}

export async function getExpenseCategories(): Promise<ExpenseCategoryRow[]> {
  await ensureExpenseCategories();
  return prisma.expenseCategory.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: { name: true, position: true },
  });
}

export async function getExpenseCategoryNames(): Promise<string[]> {
  return (await getExpenseCategories()).map((row) => row.name);
}

export async function addExpenseCategory(
  rawName: string,
): Promise<{ ok: boolean; error?: string; name?: string }> {
  await ensureExpenseCategories();
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (name.length < 2) return { ok: false, error: "Category name must be at least 2 characters." };
  const existing = await prisma.expenseCategory.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { name: true },
  });
  if (existing) return { ok: false, error: "That category already exists." };
  const max = await prisma.expenseCategory.aggregate({ _max: { position: true } });
  await prisma.expenseCategory.create({
    data: { name, position: (max._max.position ?? 0) + 1 },
  });
  return { ok: true, name };
}

export async function removeExpenseCategory(
  rawName: string,
): Promise<{ ok: boolean; error?: string }> {
  await ensureExpenseCategories();
  const name = String(rawName ?? "").trim();
  if (!name) return { ok: false, error: "Missing category." };
  const count = await prisma.expenseCategory.count();
  if (count <= 1) return { ok: false, error: "Keep at least one expense category." };
  await prisma.expenseCategory.deleteMany({ where: { name } });
  return { ok: true };
}
