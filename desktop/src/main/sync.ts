import {
  applySnapshot,
  clearPending,
  dirtyProducts,
  getSetting,
  getSettings,
  hasPendingChanges,
  pendingDeletes,
  pendingOrderUpdates,
  setSetting,
} from "./db";
import type { ConnectionTest, LocalProduct, SyncResult } from "../shared/types";

function serverBase() {
  return getSettings().serverUrl.replace(/\/+$/, "");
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

export async function testConnection(): Promise<ConnectionTest> {
  const { syncKey, serverUrl } = getSettings();
  if (!syncKey) return { ok: false, error: "Add your sync key in Settings first." };

  try {
    const response = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/sync`, {
      headers: { Authorization: `Bearer ${syncKey}` },
      signal: AbortSignal.timeout(20000),
    });
    const data = (await response.json().catch(() => ({}))) as {
      counts?: { products: number; orders: number; categories: number };
      serverTime?: string;
      error?: string;
    };
    if (response.status === 401) {
      return { ok: false, error: "The sync key was rejected. Check it in Settings." };
    }
    if (!response.ok) {
      return { ok: false, error: data.error ?? `Server responded with ${response.status}.` };
    }
    return { ok: true, counts: data.counts, serverTime: data.serverTime };
  } catch {
    return { ok: false, error: "Could not reach the website. Check the URL and your connection." };
  }
}

/**
 * Fast, cheap check used by the realtime watcher: returns changed=true when
 * the website revision moved since our last sync, or when local edits are
 * waiting to be pushed (e.g. after being offline).
 */
export async function checkForChanges(): Promise<{ changed: boolean }> {
  const settings = getSettings();
  if (!settings.syncKey) return { changed: false };
  if (hasPendingChanges()) return { changed: true };

  const stored = getSetting("lastRevision") ?? "";
  try {
    const response = await fetch(`${settings.serverUrl.replace(/\/+$/, "")}/api/sync/ping`, {
      headers: { Authorization: `Bearer ${settings.syncKey}` },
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

export async function runSync(worker: string): Promise<SyncResult> {
  const settings = getSettings();
  const at = new Date().toISOString();

  if (!settings.syncKey) {
    return { ok: false, error: "Sync key missing — add it in Settings.", pushed: 0, orders: 0, at };
  }

  const dirty = dirtyProducts();
  const deletes = pendingDeletes();
  const orderUpdates = pendingOrderUpdates();

  const payload = {
    since: settings.lastPull || new Date(0).toISOString(),
    worker: worker || "Product manager",
    products: dirty.map(toServerProduct),
    deletedSlugs: deletes,
    orderUpdates,
  };

  try {
    const response = await fetch(`${settings.serverUrl.replace(/\/+$/, "")}/api/sync`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.syncKey}`,
        "Content-Type": "application/json",
      },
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
    };

    if (response.status === 401) {
      return { ok: false, error: "The sync key was rejected.", pushed: 0, orders: 0, at };
    }
    if (!response.ok) {
      return {
        ok: false,
        error: data.error ?? `Server responded with ${response.status}.`,
        pushed: 0,
        orders: 0,
        at,
      };
    }

    applySnapshot(data as Parameters<typeof applySnapshot>[0]);
    clearPending();
    setSetting("lastSyncAt", new Date().toISOString());
    if (data.revision) setSetting("lastRevision", data.revision);

    return {
      ok: true,
      pushed: dirty.length + deletes.length + orderUpdates.length,
      orders: data.orders?.length ?? 0,
      serverTime: data.serverTime,
      at,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error && error.name === "TimeoutError"
          ? "The website took too long to respond."
          : "You appear to be offline. Changes are saved locally and will sync later.",
      pushed: 0,
      orders: 0,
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
  if (!syncKey) throw new Error("Add your sync key in Settings first.");

  const bytes = Buffer.from(base64, "base64");
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)], { type: type || "image/jpeg" }), name);

  const response = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/sync/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${syncKey}` },
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !data.url) {
    throw new Error(data.error ?? `Upload failed (${response.status}).`);
  }
  return { url: data.url };
}
