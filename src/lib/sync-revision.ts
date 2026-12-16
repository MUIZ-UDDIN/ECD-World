import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

type RevisionRow = {
  order_count: bigint | number;
  order_max: Date | string | null;
  product_count: bigint | number;
  product_max: Date | string | null;
  category_count: bigint | number;
  activity_count: bigint | number;
  activity_max: Date | string | null;
  activity_read_count: bigint | number;
};

function stamp(value: Date | string | null) {
  if (!value) return "0";
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(time) ? "0" : String(time);
}

/**
 * Cheap fingerprint of everything the desktop app mirrors from the website
 * (products, categories, orders) plus the activity feed. One round-trip to the
 * database so the desktop app can poll it every few seconds.
 */
export async function getSyncRevision(): Promise<string> {
  const rows = await prisma.$queryRaw<RevisionRow[]>(Prisma.sql`
    SELECT
      (SELECT COUNT(*) FROM "Order") AS order_count,
      (SELECT MAX("updatedAt") FROM "Order") AS order_max,
      (SELECT COUNT(*) FROM "Product") AS product_count,
      (SELECT MAX("updatedAt") FROM "Product") AS product_max,
      (SELECT COUNT(*) FROM "Category") AS category_count,
      (SELECT COUNT(*) FROM "ActivityLog") AS activity_count,
      (SELECT MAX("createdAt") FROM "ActivityLog") AS activity_max,
      (SELECT COUNT(*) FROM "ActivityLog" WHERE "read" = true) AS activity_read_count
  `);
  const row = rows[0];
  if (!row) return "empty";
  return [
    `o${Number(row.order_count)}.${stamp(row.order_max)}`,
    `p${Number(row.product_count)}.${stamp(row.product_max)}`,
    `c${Number(row.category_count)}`,
    `a${Number(row.activity_count)}.${stamp(row.activity_max)}`,
    `r${Number(row.activity_read_count)}`,
  ].join("|");
}
