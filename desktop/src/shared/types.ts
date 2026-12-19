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
  count?: number;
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

export type AuthRole = "staff" | "owner";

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

export type SyncOperationResult = {
  clientRef: string;
  ok: boolean;
  id?: string;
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
  errors?: string[];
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
  allTotal: number;
  page: number;
  pageSize: number;
};

export type AuthStatus = {
  signedIn: boolean;
  role: AuthRole | null;
  staff: Staff | null;
};

export type AuthResult = {
  ok: boolean;
  error?: string;
  staff?: Staff;
  role?: AuthRole;
};

/* ------------------------------------------------------------- expenses --- */

export const EXPENSE_CATEGORIES = [
  "Tea & food",
  "Transport",
  "Bills & rent",
  "Packaging & supplies",
  "Owner withdrawal",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type Expense = {
  id: string;
  clientRef?: string | null;
  category: string;
  description: string;
  amount: number;
  worker: string;
  createdAt: string;
  pending?: boolean;
};

export type ExpenseInput = {
  category: string;
  description?: string;
  amount: number;
};

export type ExpenseCreateResult = {
  ok: boolean;
  error?: string;
  expense?: Expense;
};

/* --------------------------------------------------------------- credit --- */

export const CREDIT_PAYMENT_METHODS = [
  "Cash",
  "Card",
  "Online transfer",
  "Bank transfer",
] as const;

export type CreditAccount = {
  id: string;
  clientRef?: string | null;
  name: string;
  contactName: string;
  phone: string;
  address: string;
  notes: string;
  archived: boolean;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  balance: number;
  pending?: boolean;
};

export type CreditInvoiceItem = {
  id?: string;
  clientRef?: string | null;
  productSlug: string;
  name: string;
  quantity: number;
  unitPrice: number;
  paidAmount?: number;
  position?: number;
  /** Client-side helper (not always present from server). */
  due?: number;
};

export type CreditInvoice = {
  id: string;
  clientRef?: string | null;
  reference: string;
  accountId: string;
  worker: string;
  notes: string;
  subtotal: number;
  createdAt: string;
  items: CreditInvoiceItem[];
  pending?: boolean;
};

export type CreditAllocation = {
  itemId?: string;
  itemRef: string;
  itemName: string;
  amount: number;
};

export type CreditPayment = {
  id: string;
  clientRef?: string | null;
  accountId: string;
  worker: string;
  amount: number;
  method: string;
  note: string;
  createdAt: string;
  allocations: CreditAllocation[];
  pending?: boolean;
};

export type CreditData = {
  accounts: CreditAccount[];
  invoices: CreditInvoice[];
  payments: CreditPayment[];
};

export type CreditAccountInput = {
  name: string;
  contactName?: string;
  phone?: string;
  address?: string;
  notes?: string;
};

export type CreditInvoiceInput = {
  accountId: string;
  items: {
    clientRef?: string;
    slug: string;
    quantity: number;
    unitPrice: number;
  }[];
  notes?: string;
};

export type CreditPaymentInput = {
  accountId: string;
  amount: number;
  method: string;
  note?: string;
  itemRefs?: string[];
};

export type CreditActionResult<T> = {
  ok: boolean;
  error?: string;
  data?: T;
};

export type EcdApi = {
  info: () => Promise<{ version: string; dbPath: string; dataDir: string }>;
  auth: {
    status: () => Promise<AuthStatus>;
    login: (args: { username: string; password: string; role?: AuthRole }) => Promise<AuthResult>;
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
    list: (args: { q?: string; category?: string; page?: number; pageSize?: number }) => Promise<ProductsPage>;
    get: (slug: string) => Promise<LocalProduct | null>;
    save: (product: ProductInput) => Promise<LocalProduct>;
    remove: (slug: string) => Promise<void>;
    setStock: (args: { slug: string; inStock: boolean }) => Promise<void>;
    suggestSku: (args: { name: string; excludeSlug?: string }) => Promise<string>;
    savePricing: (args: {
      slug: string;
      price: number | null;
      costPrice: number | null;
    }) => Promise<LocalProduct>;
  };
  orders: {
    list: (args?: { status?: string; channel?: string; q?: string }) => Promise<Order[]>;
    updateStatus: (args: { id: string; status: OrderStatus }) => Promise<void>;
  };
  sales: {
    create: (input: SaleInput) => Promise<SaleRecordResult>;
  };
  categories: () => Promise<Category[]>;
  createCategory: (args: { name: string; blurb?: string }) => Promise<CreditActionResult<Category>>;
  expenses: {
    list: () => Promise<Expense[]>;
    create: (input: ExpenseInput) => Promise<ExpenseCreateResult>;
    categories: () => Promise<string[]>;
    addCategory: (name: string) => Promise<CreditActionResult<string>>;
    removeCategory: (name: string) => Promise<CreditActionResult<null>>;
  };
  credit: {
    list: () => Promise<CreditData>;
    createAccount: (input: CreditAccountInput) => Promise<CreditActionResult<CreditAccount>>;
    createInvoice: (input: CreditInvoiceInput) => Promise<CreditActionResult<CreditInvoice>>;
    recordPayment: (input: CreditPaymentInput) => Promise<CreditActionResult<CreditPayment>>;
    archiveAccount: (args: { accountId: string; archived?: boolean }) => Promise<CreditActionResult<null>>;
    paymentMethods: () => Promise<string[]>;
    addPaymentMethod: (name: string) => Promise<CreditActionResult<string>>;
    removePaymentMethod: (name: string) => Promise<CreditActionResult<null>>;
  };
  printPage: (options?: { printerName?: string }) => Promise<{ ok: boolean; error?: string }>;
  printers: () => Promise<{ name: string; displayName: string }[]>;
  uploadImage: (args: { name: string; type: string; base64: string }) => Promise<{ url: string }>;
};
