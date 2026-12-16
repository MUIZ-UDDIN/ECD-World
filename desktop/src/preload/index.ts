import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { EcdApi, SyncResult } from "../shared/types";

const api: EcdApi = {
  info: () => ipcRenderer.invoke("app:info"),

  auth: {
    status: () => ipcRenderer.invoke("auth:status"),
    setup: (args) => ipcRenderer.invoke("auth:setup", args),
    login: (args) => ipcRenderer.invoke("auth:login", args),
    logout: () => ipcRenderer.invoke("auth:logout"),
    changePin: (args) => ipcRenderer.invoke("auth:change-pin", args),
  },

  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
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

  categories: () => ipcRenderer.invoke("categories:list"),
  uploadImage: (args) => ipcRenderer.invoke("image:upload", args),
};

contextBridge.exposeInMainWorld("ecd", api);
