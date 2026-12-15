import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { EcdApi, SyncResult } from "../shared/types";

const api: EcdApi = {
  info: () => ipcRenderer.invoke("app:info"),

  auth: {
    status: () => ipcRenderer.invoke("auth:status"),
    setup: (args) => ipcRenderer.invoke("auth:setup", args),
    login: (args) => ipcRenderer.invoke("auth:login", args),
    logout: () => ipcRenderer.invoke("auth:logout"),
    changePins: (args) => ipcRenderer.invoke("auth:change-pins", args),
  },

  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    set: (patch) => ipcRenderer.invoke("settings:set", patch),
    test: () => ipcRenderer.invoke("sync:test"),
  },

  sync: {
    run: () => ipcRenderer.invoke("sync:run"),
    onDone: (callback) => {
      const handler = (_event: IpcRendererEvent, result: SyncResult) => callback(result);
      ipcRenderer.on("sync:done", handler);
      return () => ipcRenderer.removeListener("sync:done", handler);
    },
  },

  products: {
    list: (args) => ipcRenderer.invoke("products:list", args),
    get: (slug) => ipcRenderer.invoke("products:get", slug),
    save: (product) => ipcRenderer.invoke("products:save", product),
    remove: (slug) => ipcRenderer.invoke("products:delete", slug),
    setStock: (args) => ipcRenderer.invoke("products:setStock", args),
  },

  orders: {
    list: (args) => ipcRenderer.invoke("orders:list", args),
    setStatus: (args) => ipcRenderer.invoke("orders:setStatus", args),
  },

  dashboard: () => ipcRenderer.invoke("dashboard:stats"),
  categories: () => ipcRenderer.invoke("categories:list"),
  uploadImage: (args) => ipcRenderer.invoke("image:upload", args),
  exportBackup: () => ipcRenderer.invoke("backup:export"),
  openDataFolder: () => ipcRenderer.invoke("app:openDataFolder"),
};

contextBridge.exposeInMainWorld("ecd", api);
