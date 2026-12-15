import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import path from "node:path";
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
  setOrderStatus,
  setProductStock,
  updateSettings,
} from "./db";
import { runSync, testConnection, uploadImage } from "./sync";
import type { OrderStatus, ProductInput, SyncResult } from "../shared/types";

let mainWindow: BrowserWindow | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let syncing = false;

const isDev = !app.isPackaged;

function notify(channel: string, payload: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function performSync(): Promise<SyncResult> {
  if (syncing) {
    return { ok: false, error: "A sync is already running.", pushed: 0, orders: 0, at: new Date().toISOString() };
  }
  syncing = true;
  try {
    const result = await runSync();
    notify("sync:done", result);
    return result;
  } finally {
    syncing = false;
  }
}

function scheduleAutoSync() {
  if (syncTimer) {
    clearInterval(syncTimer);
    syncTimer = null;
  }
  const settings = getSettings();
  if (!settings.autoSync || !settings.syncKey) return;
  syncTimer = setInterval(() => {
    void performSync();
  }, 60_000);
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
  ipcMain.handle("app:info", () => ({
    version: app.getVersion(),
    dbPath: getDbPath(),
    dataDir: app.getPath("userData"),
  }));

  ipcMain.handle("settings:get", () => getSettings());
  ipcMain.handle("settings:set", (_event, patch) => {
    const next = updateSettings(patch ?? {});
    scheduleAutoSync();
    return next;
  });

  ipcMain.handle("sync:test", () => testConnection());
  ipcMain.handle("sync:run", () => performSync());

  ipcMain.handle("products:list", (_event, args) => listProducts(args ?? {}));
  ipcMain.handle("products:get", (_event, slug: string) => getProduct(slug));
  ipcMain.handle("products:save", (_event, product: ProductInput) => saveProduct(product));
  ipcMain.handle("products:delete", (_event, slug: string) => deleteProduct(slug));
  ipcMain.handle("products:setStock", (_event, args: { slug: string; inStock: boolean }) =>
    setProductStock(args.slug, args.inStock),
  );

  ipcMain.handle("orders:list", (_event, args) => listOrders(args ?? {}));
  ipcMain.handle("orders:setStatus", (_event, args: { id: string; status: OrderStatus }) =>
    setOrderStatus(args.id, args.status),
  );

  ipcMain.handle("dashboard:stats", () => dashboardStats());
  ipcMain.handle("categories:list", () => getCategories());
  ipcMain.handle("image:upload", (_event, args: { name: string; type: string; base64: string }) =>
    uploadImage(args),
  );

  ipcMain.handle("backup:export", async () => {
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

  ipcMain.handle("app:openDataFolder", () => shell.openPath(app.getPath("userData")));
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
