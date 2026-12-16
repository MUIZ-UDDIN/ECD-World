export type LocalProduct = {
  slug: string;
  name: string;
  sku: string;
  shortDescription: string;
  description: string;
  price: number | null;
  costPrice: number | null;
  regularPrice: number | null;
  stock: number | null;
  onSale: boolean;
  inStock: boolean;
  featured: boolean;
  published: boolean;
  primaryCategory: string;
  categories: string[];
  images: string[];
  updatedAt: string;
  dirty: boolean;
};

export type ProductInput = Omit<LocalProduct, "dirty" | "updatedAt"> & { originalSlug?: string };

export type Category = {
  slug: string;
  name: string;
  blurb: string;
  position: number;
};

export type Settings = {
  serverUrl: string;
  syncKey: string;
  autoSync: boolean;
  lastSyncAt: string;
  lastPull: string;
  workerName: string;
};

export type SyncResult = {
  ok: boolean;
  error?: string;
  pushed: number;
  serverTime?: string;
  at: string;
};

export type ProductsPage = {
  items: LocalProduct[];
  total: number;
  page: number;
  pageSize: number;
};

export type AuthStatus = {
  setupComplete: boolean;
  signedIn: boolean;
};

export type AuthResult = {
  ok: boolean;
  error?: string;
};

export type EcdApi = {
  info: () => Promise<{ version: string; dbPath: string; dataDir: string }>;
  auth: {
    status: () => Promise<AuthStatus>;
    setup: (args: { pin: string }) => Promise<AuthResult>;
    login: (args: { name: string; pin: string }) => Promise<AuthResult>;
    logout: () => Promise<void>;
    changePin: (args: { currentPin: string; newPin: string }) => Promise<AuthResult>;
  };
  settings: {
    get: () => Promise<Settings>;
  };
  sync: {
    run: () => Promise<SyncResult>;
    onDone: (callback: (result: SyncResult) => void) => () => void;
  };
  products: {
    list: (args: { q?: string; page?: number; pageSize?: number }) => Promise<ProductsPage>;
    get: (slug: string) => Promise<LocalProduct | null>;
    save: (product: ProductInput) => Promise<LocalProduct>;
    remove: (slug: string) => Promise<void>;
    setStock: (args: { slug: string; inStock: boolean }) => Promise<void>;
  };
  categories: () => Promise<Category[]>;
  uploadImage: (args: { name: string; type: string; base64: string }) => Promise<{ url: string }>;
};
