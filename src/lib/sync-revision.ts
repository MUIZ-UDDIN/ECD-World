import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

type BaseRow = {
  order_count: bigint | number;
  order_max: Date | string | null;
  product_count: bigint | number;
  product_max: Date | string | null;
  category_count: bigint | number;
};

type OwnerRow = BaseRow & {
  activity_count: bigint | number;
  activity_max: Date | string | null;
  activity_read_count: bigint | number;
  staff_count: bigint | number;
  staff_max: Date | string | null;
  staff_seen_max: Date | string | null;
  expense_count: bigint | number;
  expense_max: Date | string | null;
  credit_account_count: bigint | number;
  credit_account_max: Date | string | null;
  credit_invoice_count: bigint | number;
  credit_invoice_max: Date | string | null;
  credit_payment_count: bigint | number;
  credit_payment_max: Date | string | null;
  expense_category_count: bigint | number;
  expense_category_max: Date | string | null;
  owner_count: bigint | number;
  owner_max: Date | string | null;
};

function stamp(value: Date | string | null) {
  if (!value) return "0";
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(time) ? "0" : String(time);
}

function baseRevision(row: BaseRow) {
  return [
    `o${Number(row.order_count)}.${stamp(row.order_max)}`,
    `p${Number(row.product_count)}.${stamp(row.product_max)}`,
    `c${Number(row.category_count)}`,
  ].join("|");
}

/**
 * Fingerprint of everything the desktop app mirrors (orders, products,
 * categories). Used by the desktop watcher so it only pulls when data changed.
 */
export async function getSyncRevision(): Promise<string> {
  const rows = await prisma.$queryRaw<BaseRow[]>(Prisma.sql`
    SELECT
      (SELECT COUNT(*) FROM "Order") AS order_count,
      (SELECT MAX("updatedAt") FROM "Order") AS order_max,
      (SELECT COUNT(*) FROM "Product") AS product_count,
      (SELECT MAX("updatedAt") FROM "Product") AS product_max,
      (SELECT COUNT(*) FROM "Category") AS category_count,
      (SELECT COUNT(*) FROM "Expense") AS expense_count,
      (SELECT MAX("createdAt") FROM "Expense") AS expense_max,
      (SELECT COUNT(*) FROM "CreditAccount") AS credit_account_count,
      (SELECT MAX("updatedAt") FROM "CreditAccount") AS credit_account_max,
      (SELECT COUNT(*) FROM "CreditInvoice") AS credit_invoice_count,
      (SELECT MAX("createdAt") FROM "CreditInvoice") AS credit_invoice_max,
      (SELECT COUNT(*) FROM "CreditPayment") AS credit_payment_count,
      (SELECT MAX("createdAt") FROM "CreditPayment") AS credit_payment_max,
      (SELECT COUNT(*) FROM "ExpenseCategory") AS expense_category_count,
      (SELECT MAX("createdAt") FROM "ExpenseCategory") AS expense_category_max
  `);
  const row = rows[0] as
    | (BaseRow & {
        expense_count: bigint | number;
        expense_max: Date | string | null;
        credit_account_count: bigint | number;
        credit_account_max: Date | string | null;
        credit_invoice_count: bigint | number;
        credit_invoice_max: Date | string | null;
        credit_payment_count: bigint | number;
        credit_payment_max: Date | string | null;
        expense_category_count: bigint | number;
        expense_category_max: Date | string | null;
      })
    | undefined;
  if (!row) return "empty";
  return [
    baseRevision(row),
    `e${Number(row.expense_count)}.${stamp(row.expense_max)}`,
    `ca${Number(row.credit_account_count)}.${stamp(row.credit_account_max)}`,
    `ci${Number(row.credit_invoice_count)}.${stamp(row.credit_invoice_max)}`,
    `cp${Number(row.credit_payment_count)}.${stamp(row.credit_payment_max)}`,
    `ec${Number(row.expense_category_count)}.${stamp(row.expense_category_max)}`,
  ].join("|");
}

/**
 * Fingerprint for owner dashboards: adds activity read/unread + deletion state
 * and staff presence so live pages (bell, Activity, Team) refresh themselves.
 */
export async function getOwnerRevision(): Promise<string> {
  const rows = await prisma.$queryRaw<OwnerRow[]>(Prisma.sql`
    SELECT
      (SELECT COUNT(*) FROM "Order") AS order_count,
      (SELECT MAX("updatedAt") FROM "Order") AS order_max,
      (SELECT COUNT(*) FROM "Product") AS product_count,
      (SELECT MAX("updatedAt") FROM "Product") AS product_max,
      (SELECT COUNT(*) FROM "Category") AS category_count,
      (SELECT COUNT(*) FROM "ActivityLog") AS activity_count,
      (SELECT MAX("createdAt") FROM "ActivityLog") AS activity_max,
      (SELECT COUNT(*) FROM "ActivityLog" WHERE "read" = true) AS activity_read_count,
      (SELECT COUNT(*) FROM "StaffUser") AS staff_count,
      (SELECT MAX("updatedAt") FROM "StaffUser") AS staff_max,
      (SELECT MAX("lastSeenAt") FROM "StaffUser") AS staff_seen_max,
      (SELECT COUNT(*) FROM "Expense") AS expense_count,
      (SELECT MAX("createdAt") FROM "Expense") AS expense_max,
      (SELECT COUNT(*) FROM "CreditAccount") AS credit_account_count,
      (SELECT MAX("updatedAt") FROM "CreditAccount") AS credit_account_max,
      (SELECT COUNT(*) FROM "CreditInvoice") AS credit_invoice_count,
      (SELECT MAX("createdAt") FROM "CreditInvoice") AS credit_invoice_max,
      (SELECT COUNT(*) FROM "CreditPayment") AS credit_payment_count,
      (SELECT MAX("createdAt") FROM "CreditPayment") AS credit_payment_max,
      (SELECT COUNT(*) FROM "ExpenseCategory") AS expense_category_count,
      (SELECT MAX("createdAt") FROM "ExpenseCategory") AS expense_category_max,
      (SELECT COUNT(*) FROM "OwnerUser") AS owner_count,
      (SELECT MAX("updatedAt") FROM "OwnerUser") AS owner_max
  `);
  const row = rows[0];
  if (!row) return "empty";
  return [
    baseRevision(row),
    `a${Number(row.activity_count)}.${stamp(row.activity_max)}`,
    `r${Number(row.activity_read_count)}`,
    `s${Number(row.staff_count)}.${stamp(row.staff_max)}.${stamp(row.staff_seen_max)}`,
    `e${Number(row.expense_count)}.${stamp(row.expense_max)}`,
    `ca${Number(row.credit_account_count)}.${stamp(row.credit_account_max)}`,
    `ci${Number(row.credit_invoice_count)}.${stamp(row.credit_invoice_max)}`,
    `cp${Number(row.credit_payment_count)}.${stamp(row.credit_payment_max)}`,
    `ec${Number(row.expense_category_count)}.${stamp(row.expense_category_max)}`,
    `ow${Number(row.owner_count)}.${stamp(row.owner_max)}`,
  ].join("|");
}
