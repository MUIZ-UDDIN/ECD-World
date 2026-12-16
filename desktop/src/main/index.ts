import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import path from "node:path";
import { setPin, setupComplete, validPin, verifyPin } from "./auth";
import {
  dashboardStats,
  deleteProduct,
  exportBackup,
  getCategories,
  getDbPath,
  getProduct,
  getSettings,
  initDb,
  listOrders,
  listProducts,
  saveProduct,
  setOrderUpdate,
  setProductStock,
  setSetting,
  updateSettings,
} from "./db";
import { checkForChanges, runSync, testConnection, uploadImage } from "./sync";
import type { OrderStatus, ProductInput, Role, SyncResult } from "../shared/types";

let mainWindow: BrowserWindow | null = null;
let watchTimer: NodeJS.Timeout | null = null;
let watchInFlight = false;
let syncing = false;

// In-memory session: cleared on every launch and on sign-out.
let currentRole: Role | null = null;
let failedAttempts = 0;
let lockedUntil = 0;

const isDev = !app.isPackaged;

function notify(channel: string, payload: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function guard(allowed: Role[]) {
  if (!currentRole || !allowed.includes(currentRole)) {
    throw new Error("Not authorised for this action.");
  }
}

/** Manager never sees cost prices; the existing value is preserved on save. */
function stripCost<T extends { costPrice: number | null }>(product: T): T {
  return currentRole === "manager" ? { ...product, costPrice: null } : product;
}

async function performSync(): Promise<SyncResult> {
  if (syncing) {
    return { ok: false, error: "A sync is already running.", pushed: 0, orders: 0, at: new Date().toISOString() };
  }
  syncing = true;
  try {
    const worker =
      currentRole === "owner" ? "Owner" : getSettings().workerName || "Product manager";
    const result = await runSync(worker);
    notify("sync:done", result);
    return result;
  } finally {
    syncing = false;
  }
}

function stopWatcher() {
  if (watchTimer) {
    clearTimeout(watchTimer);
    watchTimer = null;
  }
}

function watchDelay() {
  // Focused app feels instant; backgrounded app still syncs within a few seconds.
  if (!mainWindow || mainWindow.isDestroyed()) return 6_000;
  return mainWindow.isFocused() ? 3_000 : 6_000;
}

function scheduleAutoSync(delay?: number) {
  stopWatcher();
  const settings = getSettings();
  if (!settings.autoSync || !settings.syncKey || !currentRole) return;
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
    if (!settings.autoSync || !settings.syncKey || !currentRole) return;
    if (!syncing) {
      const check = await checkForChanges();
      if (check.changed && !syncing && currentRole) {
        await performSync();
      }
    }
  } finally {
    watchInFlight = false;
    scheduleAutoSync();
  }
}

/** Wake the watcher early (window focus, login, settings change). */
function pokeWatcher(delay = 250) {
  if (watchInFlight) return;
  const settings = getSettings();
  if (!settings.autoSync || !settings.syncKey || !currentRole) return;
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

  ipcMain.handle("auth:status", () => ({ setupComplete: setupComplete(), role: currentRole }));

  ipcMain.handle("auth:setup", (_event, args: { ownerPin?: string; managerPin?: string }) => {
    if (setupComplete()) return { ok: false, error: "Access is already set up." };
    const ownerPin = String(args?.ownerPin ?? "");
    const managerPin = String(args?.managerPin ?? "");
    if (!validPin(ownerPin) || !validPin(managerPin)) {
      return { ok: false, error: "PINs must be 4 to 8 digits." };
    }
    if (ownerPin === managerPin) {
      return { ok: false, error: "Use a different PIN for each role." };
    }
    setPin("owner", ownerPin);
    setPin("manager", managerPin);
    return { ok: true };
  });

  ipcMain.handle("auth:login", (_event, args: { role?: Role; pin?: string; name?: string }) => {
    const role: Role = args?.role === "owner" ? "owner" : "manager";
    const pin = String(args?.pin ?? "");
    if (Date.now() < lockedUntil) {
      return {
        ok: false,
        error: `Too many attempts. Try again in ${Math.ceil((lockedUntil - Date.now()) / 1000)}s.`,
      };
    }
    if (!verifyPin(role, pin)) {
      failedAttempts += 1;
      if (failedAttempts >= 5) {
        failedAttempts = 0;
        lockedUntil = Date.now() + 60_000;
        return { ok: false, error: "Too many attempts. Locked for 1 minute." };
      }
      return { ok: false, error: "Incorrect PIN." };
    }
    failedAttempts = 0;
    currentRole = role;
    if (role === "manager") {
      const name = String(args?.name ?? "").trim().slice(0, 40);
      if (name) setSetting("workerName", name);
    }
    scheduleAutoSync(300);
    return { ok: true, role };
  });

  ipcMain.handle("auth:logout", () => {
    currentRole = null;
    stopWatcher();
  });

  ipcMain.handle("auth:change-pins", (_event, args: { ownerPin?: string; managerPin?: string }) => {
    if (currentRole !== "owner") return { ok: false, error: "Only the owner can change PINs." };
    const ownerPin = args?.ownerPin ? String(args.ownerPin) : "";
    const managerPin = args?.managerPin ? String(args.managerPin) : "";
    if (!ownerPin && !managerPin) return { ok: false, error: "Enter a new PIN first." };
    if (ownerPin && !validPin(ownerPin)) return { ok: false, error: "Owner PIN must be 4 to 8 digits." };
    if (managerPin && !validPin(managerPin)) return { ok: false, error: "Manager PIN must be 4 to 8 digits." };
    if (ownerPin) setPin("owner", ownerPin);
    if (managerPin) setPin("manager", managerPin);
    return { ok: true };
  });

  /* -------------------------------------------------------------- settings --- */

  ipcMain.handle("settings:get", () => {
    const settings = getSettings();
    // The manager (and the login screen) never sees the sync key.
    return currentRole === "owner" ? settings : { ...settings, syncKey: "" };
  });

  ipcMain.handle("settings:set", (_event, patch) => {
    guard(["owner"]);
    const next = updateSettings(patch ?? {});
    scheduleAutoSync(300);
    return next;
  });

  ipcMain.handle("sync:test", (_event) => {
    guard(["owner"]);
    return testConnection();
  });

  ipcMain.handle("sync:run", () => {
    guard(["owner", "manager"]);
    return performSync();
  });

  /* -------------------------------------------------------------- products --- */

  ipcMain.handle("products:list", (_event, args) => {
    guard(["owner", "manager"]);
    const result = listProducts(args ?? {});
    return { ...result, items: result.items.map(stripCost) };
  });

  ipcMain.handle("products:get", (_event, slug: string) => {
    guard(["owner", "manager"]);
    const product = getProduct(slug);
    return product ? stripCost(product) : null;
  });

  ipcMain.handle("products:save", (_event, product: ProductInput) => {
    guard(["manager"]);
    const existing =
      getProduct(product.slug) ??
      (product.originalSlug ? getProduct(product.originalSlug) : null);
    // The manager form does not include cost price — keep what the owner had set.
    return saveProduct({ ...product, costPrice: existing ? existing.costPrice : null });
  });

  ipcMain.handle("products:delete", (_event, slug: string) => {
    guard(["manager"]);
    deleteProduct(slug);
  });

  ipcMain.handle("products:setStock", (_event, args: { slug: string; inStock: boolean }) => {
    guard(["manager"]);
    setProductStock(args.slug, args.inStock);
  });

  /* ---------------------------------------------------------------- orders --- */

  ipcMain.handle("orders:list", (_event, args) => {
    guard(["owner"]);
    return listOrders(args ?? {});
  });

  ipcMain.handle("orders:update", (_event, args: { id: string; status: OrderStatus; paymentMethod: string }) => {
    guard(["owner"]);
    setOrderUpdate(args.id, args.status, String(args.paymentMethod || "Cash"));
  });

  /* ------------------------------------------------------------- dashboard --- */

  ipcMain.handle("dashboard:stats", () => {
    guard(["owner"]);
    return dashboardStats();
  });

  ipcMain.handle("categories:list", () => {
    guard(["owner", "manager"]);
    return getCategories();
  });

  ipcMain.handle("image:upload", (_event, args: { name: string; type: string; base64: string }) => {
    guard(["manager"]);
    return uploadImage(args);
  });

  ipcMain.handle("backup:export", async () => {
    guard(["owner"]);
    if (!mainWindow) return { ok: false, error: "No window" };
    const result = await dialog.showSaveDialog(mainWindow, {
      title: "Export backup",
      defaultPath: `ecdworld-backup-${new Date().toISOString().slice(0, 10)}.db`,
      filters: [{ name: "SQLite database", extensions: ["db"] }],
    });
    if (result.canceled || !result.filePath) return { ok: false, error: "cancelled" };
    try {
      await exportBackup(result.filePath);
      return { ok: true, path: result.filePath };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Backup failed" };
    }
  });

  ipcMain.handle("app:openDataFolder", () => {
    guard(["owner"]);
    return shell.openPath(app.getPath("userData"));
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
