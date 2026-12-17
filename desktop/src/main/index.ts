import { app, BrowserWindow, ipcMain, shell } from "electron";
import path from "node:path";
import {
  ORDER_STATUSES,
  deleteProduct,
  getCategories,
  getDbPath,
  getOrder,
  getOrderByClientRef,
  getProduct,
  getSettings,
  hasPendingChanges,
  initDb,
  listOrders,
  listProducts,
  prepareLocalSale,
  saveProduct,
  setOrderStatus,
  setProductStock,
  setSetting,
} from "./db";
import { checkForChanges, runSync, setStaffToken, uploadImage } from "./sync";
import { staffHeartbeat, staffLogin, staffLogout } from "./staff";
import type {
  OrderStatus,
  ProductInput,
  SaleInput,
  SaleRecordResult,
  Staff,
  SyncResult,
  SyncSaleResult,
} from "../shared/types";

let mainWindow: BrowserWindow | null = null;
let watchTimer: NodeJS.Timeout | null = null;
let watchInFlight = false;
let syncing = false;
let queuedSyncs = 0;
let syncChain: Promise<void> = Promise.resolve();

// In-memory session: cleared on every launch, sign-out or when the owner disables the account.
let currentStaff: Staff | null = null;
let staffToken = "";
let heartbeatTimer: NodeJS.Timeout | null = null;

const isDev = !app.isPackaged;

function notify(channel: string, payload: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function guard() {
  if (!currentStaff) {
    throw new Error("Not authorised for this action.");
  }
}

/** Cost prices are never exposed to the product manager; existing value is preserved on save. */
function stripCost<T extends { costPrice: number | null }>(product: T): T {
  return { ...product, costPrice: null };
}

function workerName() {
  return currentStaff?.name || getSettings().workerName || "Product manager";
}

/**
 * Runs syncs one after another. If a sync is in flight (launch/background),
 * a save's request is queued right behind it instead of being dropped.
 */
function performSync(): Promise<SyncResult> {
  queuedSyncs += 1;
  syncing = true;
  const run = async (): Promise<SyncResult> => {
    try {
      const worker = workerName();
      const staffId = currentStaff?.id ?? "";
      const saleResults: SyncSaleResult[] = [];
      let result = await runSync(worker, staffId);
      if (result.saleResults) saleResults.push(...result.saleResults);
      // If edits/sales landed while this sync was in flight, push them right away.
      let passes = 0;
      while (result.ok && hasPendingChanges() && passes < 3) {
        passes += 1;
        result = await runSync(worker, staffId);
        if (result.saleResults) saleResults.push(...result.saleResults);
      }
      const finalResult: SyncResult = { ...result, saleResults };
      notify("sync:done", finalResult);
      return finalResult;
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
  if (!mainWindow || mainWindow.isDestroyed()) return 5_000;
  return mainWindow.isFocused() ? 2_500 : 5_000;
}

function scheduleAutoSync(delay?: number) {
  stopWatcher();
  const settings = getSettings();
  if (!settings.autoSync || !settings.syncKey || !currentStaff) return;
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
    if (!settings.autoSync || !settings.syncKey || !currentStaff) return;
    if (!syncing) {
      const check = await checkForChanges();
      if (check.changed && !syncing && currentStaff) {
        await performSync();
      }
    }
  } finally {
    watchInFlight = false;
    scheduleAutoSync();
  }
}

function pokeWatcher(delay = 250) {
  if (watchInFlight) return;
  const settings = getSettings();
  if (!settings.autoSync || !settings.syncKey || !currentStaff) return;
  scheduleAutoSync(delay);
}

/* ------------------------------------------------------------ presence --- */

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

async function heartbeatTick() {
  if (!currentStaff || !staffToken) return;
  const result = await staffHeartbeat(staffToken);
  if (result.disabled) {
    forceSignOut("Your account was disabled by the owner.");
  }
}

function startHeartbeat() {
  stopHeartbeat();
  void heartbeatTick();
  heartbeatTimer = setInterval(() => void heartbeatTick(), 20_000);
}

function forceSignOut(reason: string) {
  const token = staffToken;
  stopHeartbeat();
  stopWatcher();
  currentStaff = null;
  staffToken = "";
  setStaffToken("");
  if (token) void staffLogout(token);
  notify("auth:signed-out", { reason });
}

/* ---------------------------------------------------------- shop sales --- */

async function handleCreateSale(input: SaleInput): Promise<SaleRecordResult> {
  const prepared = prepareLocalSale(input);
  if (!prepared.ok) return { ok: false, error: prepared.error };
  const sale = prepared.sale;

  const result = await performSync();
  if (!result.ok) {
    // Saved locally with stock reduced — the watcher pushes it once back online.
    return { ok: true, queued: true, sale };
  }
  const saleResult = result.saleResults?.find((item) => item.clientId === sale.clientId);
  if (saleResult && !saleResult.ok) {
    return { ok: false, error: saleResult.error ?? "Sale could not be recorded." };
  }
  const order =
    getOrderByClientRef(sale.clientId) ??
    (saleResult?.orderId ? getOrder(saleResult.orderId) : null);
  if (order) return { ok: true, queued: false, order, sale };
  return { ok: true, queued: true, sale };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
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

  // Keep the app window on local content only; external links open in the system browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL;
    const allowed =
      isDev && devUrl
        ? url.startsWith(devUrl)
        : url.startsWith("file://");
    if (!allowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });
  mainWindow.webContents.session.setPermissionCheckHandler(() => false);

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

  ipcMain.handle("auth:status", () => ({ signedIn: Boolean(currentStaff), staff: currentStaff }));

  ipcMain.handle("auth:login", async (_event, args: { username?: string; password?: string }) => {
    const username = String(args?.username ?? "").trim().toLowerCase();
    const password = String(args?.password ?? "");
    if (!username || !password) {
      return { ok: false, error: "Enter your username and password." };
    }
    const result = await staffLogin(username, password);
    if (!result.ok) return { ok: false, error: result.error };
    currentStaff = result.session.staff;
    staffToken = result.session.token;
    setStaffToken(staffToken);
    setSetting("workerName", currentStaff.name);
    startHeartbeat();
    scheduleAutoSync(300);
    return { ok: true, staff: currentStaff };
  });

  ipcMain.handle("auth:logout", () => {
    const token = staffToken;
    stopHeartbeat();
    stopWatcher();
    currentStaff = null;
    staffToken = "";
    setStaffToken("");
    if (token) void staffLogout(token);
  });

  /* -------------------------------------------------------------- settings --- */

  ipcMain.handle("settings:get", () => {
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

  /* ---------------------------------------------------------------- orders --- */

  ipcMain.handle("orders:list", (_event, args) => {
    guard();
    return listOrders(args ?? {});
  });

  ipcMain.handle("orders:updateStatus", (_event, args: { id?: string; status?: OrderStatus }) => {
    guard();
    const id = String(args?.id ?? "");
    const status = String(args?.status ?? "") as OrderStatus;
    if (!id || !ORDER_STATUSES.includes(status)) return;
    setOrderStatus(id, status);
  });

  /* ------------------------------------------------------------ shop sales --- */

  ipcMain.handle("sales:create", (_event, input: SaleInput) => {
    guard();
    return handleCreateSale(input ?? { items: [], paymentMethod: "Cash" });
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

    // Sync only runs after a staff member signs in (the sync API requires a staff session).

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
