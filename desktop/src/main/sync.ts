import {
  applySnapshot,
  dirtyProducts,
  getSetting,
  getSettings,
  hasPendingChanges,
  pendingCategories,
  pendingCategorySlugs,
  pendingCreditAccountArchiveRows,
  pendingCreditAccounts,
  pendingCreditInvoices,
  pendingCreditPaymentMethodOps,
  pendingCreditPayments,
  pendingDeletes,
  pendingExpenseCategoryOps,
  pendingExpenses,
  pendingOrderUpdates,
  pendingSales,
  removePendingSales,
  setSetting,
} from "./db";
import type { LocalProduct, SyncResult } from "../shared/types";

let activeStaffToken = "";

/** Main process keeps the staff JWT in memory; sync requests present it via X-Staff-Token. */
export function setStaffToken(token: string) {
  activeStaffToken = token;
}

function syncHeaders(extra: Record<string, string> = {}) {
  return {
    Authorization: `Bearer ${getSettings().syncKey}`,
    ...(activeStaffToken ? { "X-Staff-Token": activeStaffToken } : {}),
    ...extra,
  };
}

function toServerProduct(product: LocalProduct) {
  return {
    slug: product.slug,
    name: product.name,
    sku: product.sku || null,
    shortDescription: product.shortDescription,
    description: product.description,
    price: product.price,
    costPrice: product.costPrice,
    regularPrice: product.regularPrice,
    stock: product.stock,
    onSale: product.onSale,
    inStock: product.inStock,
    featured: product.featured,
    published: product.published,
    primaryCategory: product.primaryCategory || null,
    categories: product.categories,
    images: product.images,
  };
}

/**
 * Fast, cheap check used by the realtime watcher: returns changed=true when
 * the website revision moved since our last sync, or when local changes
 * (product edits, order status updates, shop sales) are waiting to be pushed.
 */
export async function checkForChanges(): Promise<{ changed: boolean }> {
  const settings = getSettings();
  if (!settings.syncKey) return { changed: false };
  if (hasPendingChanges()) return { changed: true };

  const stored = getSetting("lastRevision") ?? "";
  try {
    const response = await fetch(`${settings.serverUrl.replace(/\/+$/, "")}/api/sync/ping`, {
      headers: syncHeaders(),
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!response.ok) return { changed: false };
    const data = (await response.json().catch(() => ({}))) as { revision?: string };
    if (!data.revision) return { changed: false };
    return { changed: data.revision !== stored };
  } catch {
    return { changed: false };
  }
}

export async function runSync(worker: string, staffId = ""): Promise<SyncResult> {
  const settings = getSettings();
  const at = new Date().toISOString();

  if (!settings.syncKey) {
    return { ok: false, error: "Sync key missing — reinstall the app.", pushed: 0, at };
  }
  if (!activeStaffToken) {
    return { ok: false, error: "Sign in to sync.", pushed: 0, at };
  }

  const dirty = dirtyProducts();
  const deletes = pendingDeletes();
  const statusUpdates = pendingOrderUpdates();
  const sales = pendingSales();
  const categoriesToPush = pendingCategories();
  const categorySlugs = pendingCategorySlugs();
  const expensesToPush = pendingExpenses();
  const creditAccountsToPush = pendingCreditAccounts();
  const creditInvoicesToPush = pendingCreditInvoices();
  const creditPaymentsToPush = pendingCreditPayments();
  const creditArchiveRows = pendingCreditAccountArchiveRows();
  const creditArchivesToPush = creditArchiveRows.map((row) => row.payload);
  const expenseCategoryOps = pendingExpenseCategoryOps();
  const creditMethodOps = pendingCreditPaymentMethodOps();
  const expenseIds = expensesToPush.map((item) => item.clientRef);
  const creditAccountIds = creditAccountsToPush.map((item) => item.clientRef);
  const creditInvoiceIds = creditInvoicesToPush.map((item) => item.clientRef);
  const creditPaymentIds = creditPaymentsToPush.map((item) => item.clientRef);
  const creditArchiveIds = creditArchiveRows.map((row) => row.clientId);

  const productStamps: Record<string, string> = {};
  for (const product of dirty) productStamps[product.slug] = product.updatedAt;
  const orderStatusStamps: Record<string, string> = {};
  for (const update of statusUpdates) orderStatusStamps[update.id] = update.stamp;

  const payload = {
    since: settings.lastPull || new Date(0).toISOString(),
    worker: worker || "Product manager",
    staffId: staffId || "",
    products: dirty.map(toServerProduct),
    newCategories: categoriesToPush,
    deletedSlugs: deletes,
    orderUpdates: statusUpdates.map((update) => ({ id: update.id, status: update.status })),
    shopSales: sales.map((sale) => ({
      clientId: sale.clientId,
      items: sale.items.map((item) => ({
        slug: item.slug,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
      paymentMethod: sale.paymentMethod,
      customerName: sale.customerName,
      phone: sale.phone,
      notes: sale.notes,
    })),
    expenses: expensesToPush,
    newExpenseCategories: expenseCategoryOps.added.map((name) => ({ name })),
    removedExpenseCategories: expenseCategoryOps.removed,
    creditAccounts: creditAccountsToPush,
    creditInvoices: creditInvoicesToPush,
    creditPayments: creditPaymentsToPush,
    creditAccountArchives: creditArchivesToPush,
    newCreditPaymentMethods: creditMethodOps.added.map((name) => ({ name })),
    removedCreditPaymentMethods: creditMethodOps.removed,
  };

  try {
    const response = await fetch(`${settings.serverUrl.replace(/\/+$/, "")}/api/sync`, {
      method: "POST",
      headers: syncHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      serverTime?: string;
      revision?: string;
      products?: unknown[];
      categories?: unknown[];
      orders?: unknown[];
      expenses?: unknown[];
      credit?: {
        accounts: unknown[];
        invoices: unknown[];
        payments: unknown[];
      };
      saleResults?: { clientId: string; ok: boolean; orderId?: string; reference?: string; error?: string }[];
      expenseResults?: { clientRef: string; ok: boolean; error?: string }[];
      creditResults?: {
        accounts: { clientRef: string; ok: boolean; error?: string }[];
        invoices: { clientRef: string; ok: boolean; error?: string }[];
        payments: { clientRef: string; ok: boolean; error?: string }[];
      };
    };

    if (response.status === 401) {
      return {
        ok: false,
        error: data.error?.includes("sign-in") ? "Your session expired. Sign in again." : "The sync key was rejected.",
        pushed: 0,
        at,
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        error: data.error ?? `Server responded with ${response.status}.`,
        pushed: 0,
        at,
      };
    }

    applySnapshot(data as Parameters<typeof applySnapshot>[0], {
      productStamps,
      deletedSlugs: deletes,
      orderStatusStamps,
      categorySlugs,
      expenseIds,
      creditAccountIds,
      creditInvoiceIds,
      creditPaymentIds,
      creditArchiveIds,
      expenseCategoryAdds: expenseCategoryOps.added,
      expenseCategoryRemoves: expenseCategoryOps.removed,
      creditPaymentMethodAdds: creditMethodOps.added,
      creditPaymentMethodRemoves: creditMethodOps.removed,
    });
    const saleResults = data.saleResults ?? [];
    removePendingSales(
      saleResults
        .filter((result) => result && result.clientId)
        .map((result) => result.clientId),
    );
    setSetting("lastSyncAt", new Date().toISOString());
    if (data.revision) setSetting("lastRevision", data.revision);

    const errors: string[] = [];
    for (const result of data.expenseResults ?? []) {
      if (!result.ok && result.error) errors.push(result.error);
    }
    for (const group of [
      data.creditResults?.accounts ?? [],
      data.creditResults?.invoices ?? [],
      data.creditResults?.payments ?? [],
    ]) {
      for (const result of group) {
        if (!result.ok && result.error) errors.push(result.error);
      }
    }

    return {
      ok: true,
      pushed:
        dirty.length +
        deletes.length +
        statusUpdates.length +
        sales.length +
        categoriesToPush.length +
        expensesToPush.length +
        creditAccountsToPush.length +
        creditInvoicesToPush.length +
        creditPaymentsToPush.length +
        creditArchivesToPush.length +
        expenseCategoryOps.added.length +
        expenseCategoryOps.removed.length +
        creditMethodOps.added.length +
        creditMethodOps.removed.length,
      serverTime: data.serverTime,
      at,
      saleResults,
      errors,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error && error.name === "TimeoutError"
          ? "The website took too long to respond."
          : "You appear to be offline. Changes are saved locally and will sync later.",
      pushed: 0,
      at,
    };
  }
}

export async function uploadImage({
  name,
  type,
  base64,
}: {
  name: string;
  type: string;
  base64: string;
}): Promise<{ url: string }> {
  const { syncKey, serverUrl } = getSettings();
  if (!syncKey) throw new Error("Sync key missing — reinstall the app.");

  const bytes = Buffer.from(base64, "base64");
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)], { type: type || "image/jpeg" }), name);

  const response = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/sync/upload`, {
    method: "POST",
    headers: syncHeaders(),
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !data.url) {
    throw new Error(data.error ?? `Upload failed (${response.status}).`);
  }
  return { url: data.url };
}
