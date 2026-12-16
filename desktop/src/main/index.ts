import { app, BrowserWindow, ipcMain, shell } from "electron";
import path from "node:path";
import { setPin, setupComplete, validPin, verifyPin } from "./auth";
import {
  deleteProduct,
  getCategories,
  getDbPath,
  getProduct,
  getSettings,
  hasPendingChanges,
  initDb,
  listProducts,
  saveProduct,
  setProductStock,
  setSetting,
} from "./db";
import { checkForChanges, runSync, uploadImage } from "./sync";
import type { ProductInput, SyncResult } from "../shared/types";

let mainWindow: BrowserWindow | null = null;
let watchTimer: NodeJS.Timeout | null = null;
let watchInFlight = false;
let syncing = false;
let queuedSyncs = 0;
let syncChain: Promise<void> = Promise.resolve();

// In-memory session: cleared on every launch and on sign-out.
let signedIn = false;
let failedAttempts = 0;
let lockedUntil = 0;

const isDev = !app.isPackaged;

function notify(channel: string, payload: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function guard() {
  if (!signedIn) {
    throw new Error("Not authorised for this action.");
  }
}

/** The product manager never sees cost prices; the existing value is preserved on save. */
function stripCost<T extends { costPrice: number | null }>(product: T): T {
  return { ...product, costPrice: null };
}

/**
 * Runs syncs one after another. If a sync is in flight (launch/background),
 * a save's request is queued right behind it instead of being dropped, so the
 * latest local changes are always pushed as soon as the current run finishes.
 */
function performSync(): Promise<SyncResult> {
  queuedSyncs += 1;
  syncing = true;
  const run = async (): Promise<SyncResult> => {
    try {
      const worker = getSettings().workerName || "Product manager";
      let result = await runSync(worker);
      // If the manager edited something while this sync was in flight, those
      // edits are preserved locally — push them right away.
      let passes = 0;
      while (result.ok && hasPendingChanges() && passes < 3) {
        passes += 1;
        result = await runSync(worker);
      }
      notify("sync:done", result);
      return result;
    } finally {
      queuedSyncs = Math.max(0, queuedSyncs - 1);
      if (queuedSyncs === 0) syncing = false;
    }
  };
  const next = syncChain.then(run, run);
  syncChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function stopWatcher() {
  if (watchTimer) {
    clearTimeout(watchTimer);
    watchTimer = null;
  }
}

function watchDelay() {
  // Focused app feels instant; backgrounded app still syncs within a few seconds.
  if (!mainWindow || mainWindow.isDestroyed()) return 5_000;
  return mainWindow.isFocused() ? 2_500 : 5_000;
}

function scheduleAutoSync(delay?: number) {
  stopWatcher();
  const settings = getSettings();
  if (!settings.autoSync || !settings.syncKey || !signedIn) return;
  watchTimer = setTimeout(() => void watchTick(), delay ?? watchDelay());
}

async function watchTick() {
  watchTimer = null;
  if (watchInFlight) {
    scheduleAutoSync();
    return;
  }
  watchInFlight = true;
  try {
    const settings = getSettings();
    if (!settings.autoSync || !settings.syncKey || !signedIn) return;
    if (!syncing) {
      const check = await checkForChanges();
      if (check.changed && !syncing && signedIn) {
        await performSync();
      }
    }
  } finally {
    watchInFlight = false;
    scheduleAutoSync();
  }
}

/** Wake the watcher early (window focus, login). */
function pokeWatcher(delay = 250) {
  if (watchInFlight) return;
  const settings = getSettings();
  if (!settings.autoSync || !settings.syncKey || !signedIn) return;
  scheduleAutoSync(delay);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: "#fbf8f3",
    title: "ECD World Manager",
    icon: path.join(app.getAppPath(), "resources", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("focus", () => pokeWatcher(200));
  mainWindow.on("show", () => pokeWatcher(200));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function registerIpc() {
  /* ------------------------------------------------------------------ app --- */

  ipcMain.handle("app:info", () => ({
    version: app.getVersion(),
    dbPath: getDbPath(),
    dataDir: app.getPath("userData"),
  }));

  /* ----------------------------------------------------------------- auth --- */

  ipcMain.handle("auth:status", () => ({ setupComplete: setupComplete(), signedIn }));

  ipcMain.handle("auth:setup", (_event, args: { pin?: string }) => {
    if (setupComplete()) return { ok: false, error: "Access is already set up." };
    const pin = String(args?.pin ?? "");
    if (!validPin(pin)) return { ok: false, error: "PIN must be 4 to 8 digits." };
    setPin(pin);
    return { ok: true };
  });

  ipcMain.handle("auth:login", (_event, args: { pin?: string; name?: string }) => {
    const pin = String(args?.pin ?? "");
    const name = String(args?.name ?? "").trim().slice(0, 40);
    if (Date.now() < lockedUntil) {
      return {
        ok: false,
        error: `Too many attempts. Try again in ${Math.ceil((lockedUntil - Date.now()) / 1000)}s.`,
      };
    }
    if (!name) return { ok: false, error: "Enter your name." };
    if (!verifyPin(pin)) {
      failedAttempts += 1;
      if (failedAttempts >= 5) {
        failedAttempts = 0;
        lockedUntil = Date.now() + 60_000;
        return { ok: false, error: "Too many attempts. Locked for 1 minute." };
      }
      return { ok: false, error: "Incorrect PIN." };
    }
    failedAttempts = 0;
    signedIn = true;
    setSetting("workerName", name);
    scheduleAutoSync(300);
    return { ok: true };
  });

  ipcMain.handle("auth:logout", () => {
    signedIn = false;
    stopWatcher();
  });

  ipcMain.handle("auth:change-pin", (_event, args: { currentPin?: string; newPin?: string }) => {
    guard();
    const currentPin = String(args?.currentPin ?? "");
    const newPin = String(args?.newPin ?? "");
    if (!verifyPin(currentPin)) return { ok: false, error: "Current PIN is incorrect." };
    if (!validPin(newPin)) return { ok: false, error: "New PIN must be 4 to 8 digits." };
    setPin(newPin);
    return { ok: true };
  });

  /* -------------------------------------------------------------- settings --- */

  ipcMain.handle("settings:get", () => {
    // The renderer never needs the sync key.
    return { ...getSettings(), syncKey: "" };
  });

  ipcMain.handle("sync:run", () => {
    guard();
    return performSync();
  });

  /* -------------------------------------------------------------- products --- */

  ipcMain.handle("products:list", (_event, args) => {
    guard();
    const result = listProducts(args ?? {});
    return { ...result, items: result.items.map(stripCost) };
  });

  ipcMain.handle("products:get", (_event, slug: string) => {
    guard();
    const product = getProduct(slug);
    return product ? stripCost(product) : null;
  });

  ipcMain.handle("products:save", (_event, product: ProductInput) => {
    guard();
    const existing =
      getProduct(product.slug) ??
      (product.originalSlug ? getProduct(product.originalSlug) : null);
    // The product form does not include cost price — keep what the owner set.
    return saveProduct({ ...product, costPrice: existing ? existing.costPrice : null });
  });

  ipcMain.handle("products:delete", (_event, slug: string) => {
    guard();
    deleteProduct(slug);
  });

  ipcMain.handle("products:setStock", (_event, args: { slug: string; inStock: boolean }) => {
    guard();
    setProductStock(args.slug, args.inStock);
  });

  ipcMain.handle("categories:list", () => {
    guard();
    return getCategories();
  });

  ipcMain.handle("image:upload", (_event, args: { name: string; type: string; base64: string }) => {
    guard();
    return uploadImage(args);
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    initDb(path.join(app.getPath("userData"), "ecdworld.db"));
    registerIpc();
    createWindow();
    scheduleAutoSync();

    // give the renderer a moment, then pull once on launch
    setTimeout(() => {
      if (getSettings().syncKey) void performSync();
    }, 2000);

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
