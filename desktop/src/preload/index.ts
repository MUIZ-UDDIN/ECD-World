import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { EcdApi, SyncResult } from "../shared/types";

const api: EcdApi = {
  info: () => ipcRenderer.invoke("app:info"),

  auth: {
    status: () => ipcRenderer.invoke("auth:status"),
    login: (args) => ipcRenderer.invoke("auth:login", args),
    logout: () => ipcRenderer.invoke("auth:logout"),
    onSignedOut: (callback) => {
      const handler = (_event: IpcRendererEvent, payload: { reason?: string }) => callback(payload);
      ipcRenderer.on("auth:signed-out", handler);
      return () => ipcRenderer.removeListener("auth:signed-out", handler);
    },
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
    suggestSku: (args) => ipcRenderer.invoke("products:suggestSku", args),
    savePricing: (args) => ipcRenderer.invoke("products:savePricing", args),
  },

  orders: {
    list: (args) => ipcRenderer.invoke("orders:list", args),
    updateStatus: (args) => ipcRenderer.invoke("orders:updateStatus", args),
  },

  sales: {
    create: (input) => ipcRenderer.invoke("sales:create", input),
  },

  categories: () => ipcRenderer.invoke("categories:list"),
  createCategory: (args) => ipcRenderer.invoke("categories:create", args),

  expenses: {
    list: () => ipcRenderer.invoke("expenses:list"),
    create: (input) => ipcRenderer.invoke("expenses:create", input),
    categories: () => ipcRenderer.invoke("expenses:categories"),
    addCategory: (name) => ipcRenderer.invoke("expenses:addCategory", name),
    removeCategory: (name) => ipcRenderer.invoke("expenses:removeCategory", name),
  },

  credit: {
    list: () => ipcRenderer.invoke("credit:list"),
    createAccount: (input) => ipcRenderer.invoke("credit:createAccount", input),
    createInvoice: (input) => ipcRenderer.invoke("credit:createInvoice", input),
    recordPayment: (input) => ipcRenderer.invoke("credit:recordPayment", input),
    archiveAccount: (args) => ipcRenderer.invoke("credit:archiveAccount", args),
    paymentMethods: () => ipcRenderer.invoke("credit:paymentMethods"),
    addPaymentMethod: (name) => ipcRenderer.invoke("credit:addPaymentMethod", name),
    removePaymentMethod: (name) => ipcRenderer.invoke("credit:removePaymentMethod", name),
  },

  printPage: (options) => ipcRenderer.invoke("app:print", options),
  printers: () => ipcRenderer.invoke("app:printers"),
  uploadImage: (args) => ipcRenderer.invoke("image:upload", args),
};

contextBridge.exposeInMainWorld("ecd", api);
