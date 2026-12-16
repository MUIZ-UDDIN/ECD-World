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

export type OrderStatus =
  | "new"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled";

export type OrderItem = {
  id?: string;
  productSlug: string;
  name: string;
  quantity: number;
  unitPrice: number | null;
};

export type Order = {
  id: string;
  reference: string;
  channel: string;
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

export type Staff = {
  id: string;
  name: string;
  username: string;
};

export type Settings = {
  serverUrl: string;
  syncKey: string;
  autoSync: boolean;
  lastSyncAt: string;
  lastPull: string;
  workerName: string;
};

export type SyncSaleResult = {
  clientId: string;
  ok: boolean;
  orderId?: string;
  reference?: string;
  error?: string;
};

export type SyncResult = {
  ok: boolean;
  error?: string;
  pushed: number;
  serverTime?: string;
  at: string;
  saleResults?: SyncSaleResult[];
};

export type SaleInput = {
  items: { slug: string; quantity: number; unitPrice: number }[];
  paymentMethod: string;
  customerName?: string;
  phone?: string;
  notes?: string;
};

export type PendingSale = {
  clientId: string;
  createdAt: string;
  paymentMethod: string;
  customerName: string;
  phone: string;
  notes: string;
  subtotal: number;
  items: { slug: string; name: string; quantity: number; unitPrice: number }[];
};

export type SaleRecordResult = {
  ok: boolean;
  error?: string;
  queued?: boolean;
  order?: Order;
  sale?: PendingSale;
};

export type ProductsPage = {
  items: LocalProduct[];
  total: number;
  page: number;
  pageSize: number;
};

export type AuthStatus = {
  signedIn: boolean;
  staff: Staff | null;
};

export type AuthResult = {
  ok: boolean;
  error?: string;
  staff?: Staff;
};

export type EcdApi = {
  info: () => Promise<{ version: string; dbPath: string; dataDir: string }>;
  auth: {
    status: () => Promise<AuthStatus>;
    login: (args: { username: string; password: string }) => Promise<AuthResult>;
    logout: () => Promise<void>;
    onSignedOut: (callback: (payload: { reason?: string }) => void) => () => void;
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
  orders: {
    list: (args?: { status?: string; channel?: string; q?: string }) => Promise<Order[]>;
    updateStatus: (args: { id: string; status: OrderStatus }) => Promise<void>;
  };
  sales: {
    create: (input: SaleInput) => Promise<SaleRecordResult>;
  };
  categories: () => Promise<Category[]>;
  uploadImage: (args: { name: string; type: string; base64: string }) => Promise<{ url: string }>;
};
