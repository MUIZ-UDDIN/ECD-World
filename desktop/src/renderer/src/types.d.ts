import type { EcdApi } from "../../shared/types";

declare global {
  interface Window {
    ecd: EcdApi;
  }
}

export {};
