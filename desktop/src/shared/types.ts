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

export type OrderItem = {
  id: string;
  productSlug: string;
  name: string;
  quantity: number;
  unitPrice: number | null;
};

export type OrderStatus =
  | "new"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled";

export type Order = {
  id: string;
  reference: string;
  status: OrderStatus;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  notes: string | null;
  paymentMethod: string;
  subtotal: number;
  quoteCount: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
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
  orders: number;
  serverTime?: string;
  at: string;
};

export type ConnectionTest = {
  ok: boolean;
  error?: string;
  counts?: { products: number; orders: number; categories: number };
  serverTime?: string;
};

export type DashboardStats = {
  revenue: number;
  cost: number;
  profit: number;
  costCoverage: { known: number; total: number };
  orders: number;
  activeOrders: number;
  outOfStock: number;
  lowStockCount: number;
  avgOrder: number;
  monthRevenue: number;
  series: { date: string; label: string; revenue: number; orders: number }[];
  topProducts: { name: string; slug: string; quantity: number; revenue: number }[];
  lowStock: { slug: string; name: string; stock: number | null; inStock: boolean }[];
  recentOrders: Order[];
};

export type ProductsPage = {
  items: LocalProduct[];
  total: number;
  page: number;
  pageSize: number;
};

export type Role = "owner" | "manager";

export type AuthStatus = {
  setupComplete: boolean;
  role: Role | null;
};

export type AuthResult = {
  ok: boolean;
  error?: string;
  role?: Role;
};

export type EcdApi = {
  info: () => Promise<{ version: string; dbPath: string; dataDir: string }>;
  auth: {
    status: () => Promise<AuthStatus>;
    setup: (args: { ownerPin: string; managerPin: string }) => Promise<AuthResult>;
    login: (args: { role: Role; pin: string; name?: string }) => Promise<AuthResult>;
    logout: () => Promise<void>;
    changePins: (args: { ownerPin?: string; managerPin?: string }) => Promise<AuthResult>;
  };
  settings: {
    get: () => Promise<Settings>;
    set: (patch: Partial<Pick<Settings, "serverUrl" | "syncKey" | "autoSync">>) => Promise<Settings>;
    test: () => Promise<ConnectionTest>;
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
  orders: {
    list: (args?: { status?: string; q?: string }) => Promise<Order[]>;
    update: (args: { id: string; status: OrderStatus; paymentMethod: string }) => Promise<void>;
  };
  dashboard: () => Promise<DashboardStats>;
  categories: () => Promise<Category[]>;
  uploadImage: (args: { name: string; type: string; base64: string }) => Promise<{ url: string }>;
  exportBackup: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  openDataFolder: () => Promise<void>;
};
