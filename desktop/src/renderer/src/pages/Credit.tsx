import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  CheckCircle2,
  CreditCard,
  FileText,
  Minus,
  Plus,
  Printer,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import {
  CREDIT_PAYMENT_METHODS,
  type CreditAccount,
  type CreditData,
  type CreditInvoice,
  type CreditInvoiceItem,
  type LocalProduct,
} from "../../../shared/types";
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from "../components/ui";
import { LiveSearch, type LiveSearchSuggestion } from "../components/LiveSearch";
import { cn, formatDateTime, formatPrice, imageUrl } from "../lib/format";

type CartLine = {
  slug: string;
  name: string;
  quantity: number;
  unitPrice: string;
  stock: number | null;
};

type SlipItem = CreditInvoiceItem & {
  ref: string;
  amount: number;
  paid: number;
  due: number;
};

type SlipData = {
  invoice: CreditInvoice;
  account: CreditAccount;
  items: SlipItem[];
  allCount: number;
  invoicePaid: number;
  invoiceDue: number;
  accountBalance: number;
  includeUnpaid: boolean;
  includePaid: boolean;
};

type PrintTarget = { invoice: CreditInvoice; account: CreditAccount };

const EMPTY_ACCOUNT = { name: "", contactName: "", phone: "", address: "", notes: "" };

function itemDue(item: CreditInvoiceItem) {
  return Math.max(0, item.unitPrice * item.quantity - (item.paidAmount ?? 0));
}

function itemRef(item: CreditInvoiceItem) {
  return item.clientRef ?? item.id ?? "";
}

function itemStatus(item: CreditInvoiceItem) {
  const due = itemDue(item);
  if (due <= 0) return "Paid";
  return (item.paidAmount ?? 0) > 0 ? "Partial" : "Unpaid";
}

function buildSlip(
  invoice: CreditInvoice,
  account: CreditAccount,
  includeUnpaid: boolean,
  includePaid: boolean,
): SlipData {
  const items: SlipItem[] = invoice.items.map((item) => ({
    ...item,
    ref: itemRef(item),
    amount: item.unitPrice * item.quantity,
    paid: Math.min(item.unitPrice * item.quantity, item.paidAmount ?? 0),
    due: itemDue(item),
  }));
  return {
    invoice,
    account,
    items: items.filter((item) => (item.due > 0 ? includeUnpaid : includePaid)),
    allCount: items.length,
    invoicePaid: items.reduce((sum, item) => sum + item.paid, 0),
    invoiceDue: items.reduce((sum, item) => sum + item.due, 0),
    accountBalance: account.balance,
    includeUnpaid,
    includePaid,
  };
}

export default function Credit({
  serverUrl,
  refreshKey,
  onChanged,
  onToast,
  onSync,
}: {
  serverUrl: string;
  refreshKey: number;
  onChanged: () => void;
  onToast: (message: string) => void;
  onSync: () => void;
}) {
  const [data, setData] = useState<CreditData>({ accounts: [], invoices: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");

  const [accountOpen, setAccountOpen] = useState(false);
  const [accountForm, setAccountForm] = useState(EMPTY_ACCOUNT);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);

  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [productQuery, setProductQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [invoiceNotes, setInvoiceNotes] = useState("");
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [invoiceBusy, setInvoiceBusy] = useState(false);

  const [selectedItemRefs, setSelectedItemRefs] = useState<string[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<string>(CREDIT_PAYMENT_METHODS[0]);
  const [payNote, setPayNote] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState(false);

  const [printFor, setPrintFor] = useState<PrintTarget | null>(null);
  const [includeUnpaid, setIncludeUnpaid] = useState(true);
  const [includePaid, setIncludePaid] = useState(false);
  const [slip, setSlip] = useState<SlipData | null>(null);
  const [printing, setPrinting] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const load = useCallback(async () => {
    const result = await window.ecd.credit.list();
    setData(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const activeAccounts = useMemo(
    () => data.accounts.filter((account) => !account.archived),
    [data.accounts],
  );

  const selectedAccount = useMemo(() => {
    return (
      activeAccounts.find((account) => account.id === selectedId || account.clientRef === selectedId) ??
      activeAccounts[0] ??
      null
    );
  }, [activeAccounts, selectedId]);

  useEffect(() => {
    setPayAmount("");
    setPayNote("");
    setPayError(null);
    setSelectedItemRefs([]);
  }, [selectedAccount?.id]);

  const totals = useMemo(() => {
    const outstanding = activeAccounts.reduce(
      (sum, account) => sum + Math.max(0, account.balance),
      0,
    );
    const withBalance = activeAccounts.filter((account) => account.balance > 0).length;
    const invoiced = data.invoices
      .filter((invoice) => activeAccounts.some((account) => account.id === invoice.accountId))
      .reduce((sum, invoice) => sum + invoice.subtotal, 0);
    const paid = data.payments
      .filter((payment) => activeAccounts.some((account) => account.id === payment.accountId))
      .reduce((sum, payment) => sum + payment.amount, 0);
    return { outstanding, withBalance, invoiced, paid };
  }, [activeAccounts, data.invoices, data.payments]);

  const filteredAccounts = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...activeAccounts]
      .filter(
        (account) =>
          !term ||
          [account.name, account.contactName, account.phone, account.address, account.clientRef ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(term),
      )
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
  }, [activeAccounts, query]);

  const accountSuggestions = useMemo<LiveSearchSuggestion[]>(() => {
    const list: LiveSearchSuggestion[] = [];
    const seen = new Set<string>();
    const push = (label: string, hint: string, value: string) => {
      const key = value.trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({ label, hint, value });
    };
    for (const account of activeAccounts) {
      push(
        account.name,
        [account.contactName, account.phone, formatPrice(account.balance)].filter(Boolean).join(" · "),
        account.name,
      );
      if (account.contactName) {
        push(account.contactName, `Contact · ${account.name}`, account.contactName);
      }
      if (account.phone) push(account.phone, `Phone · ${account.name}`, account.phone);
      if (account.address) push(account.address, `Address · ${account.name}`, account.address);
    }
    return list;
  }, [activeAccounts]);

  const accountInvoices = selectedAccount
    ? data.invoices.filter((invoice) => invoice.accountId === selectedAccount.id)
    : [];
  const accountPayments = selectedAccount
    ? data.payments.filter((payment) => payment.accountId === selectedAccount.id)
    : [];

  const outstandingItems = useMemo(() => {
    return accountInvoices.flatMap((invoice) =>
      invoice.items
        .map((item) => ({
          ...item,
          ref: itemRef(item),
          invoiceId: invoice.id,
          invoiceReference: invoice.reference,
          due: itemDue(item),
        }))
        .filter((item) => item.due > 0 && item.ref),
    );
  }, [accountInvoices]);

  const selectedDue = outstandingItems
    .filter((item) => selectedItemRefs.includes(item.ref))
    .reduce((sum, item) => sum + item.due, 0);

  const filteredProducts = useMemo(() => {
    const term = productQuery.trim().toLowerCase();
    return products
      .filter((product) => product.inStock)
      .filter(
        (product) =>
          !term ||
          [product.name, product.sku, product.slug].join(" ").toLowerCase().includes(term),
      )
      .slice(0, 40);
  }, [products, productQuery]);

  const productSuggestions = useMemo<LiveSearchSuggestion[]>(
    () =>
      products
        .filter((product) => product.inStock)
        .map((product) => ({
          label: product.name,
          hint: [
            product.sku,
            product.stock === null ? "Untracked" : `${product.stock} left`,
            product.price === null ? "Set rate" : formatPrice(product.price),
          ]
            .filter(Boolean)
            .join(" · "),
          value: product.name,
        })),
    [products],
  );

  const cartTotal = cart.reduce(
    (sum, line) => sum + (Number.parseInt(line.unitPrice || "0", 10) || 0) * line.quantity,
    0,
  );

  /* ------------------------------------------------------------- accounts --- */

  const submitAccount = async () => {
    setAccountError(null);
    if (!accountForm.name.trim()) {
      setAccountError("Enter the company, school or customer name.");
      return;
    }
    setAccountBusy(true);
    try {
      const result = await window.ecd.credit.createAccount(accountForm);
      if (!result.ok || !result.data) {
        setAccountError(result.error ?? "Could not add the account.");
        return;
      }
      setAccountOpen(false);
      setAccountForm(EMPTY_ACCOUNT);
      await load();
      setSelectedId(result.data.id);
      onToast(`${result.data.name} added to credit accounts — syncing.`);
      onChanged();
      onSync();
    } finally {
      setAccountBusy(false);
    }
  };

  const archiveSelectedAccount = async () => {
    if (!selectedAccount) return;
    if (
      !window.confirm(
        `Remove ${selectedAccount.name} from active credit accounts? Invoices and payment history stay saved and the owner can restore it.`,
      )
    ) {
      return;
    }
    setArchiving(true);
    try {
      const result = await window.ecd.credit.archiveAccount({
        accountId: selectedAccount.id,
        archived: true,
      });
      if (!result.ok) {
        onToast(result.error ?? "Could not remove the account.");
        return;
      }
      setSelectedId("");
      await load();
      onToast(`${selectedAccount.name} removed from active accounts — history kept.`);
      onChanged();
      onSync();
    } finally {
      setArchiving(false);
    }
  };

  /* ------------------------------------------------------- credit invoice --- */

  const openInvoice = async () => {
    if (!selectedAccount) return;
    setInvoiceError(null);
    setInvoiceNotes("");
    setCart([]);
    setProductQuery("");
    const page = await window.ecd.products.list({ page: 1, pageSize: 500 });
    setProducts(page.items);
    setInvoiceOpen(true);
  };

  const addProduct = (product: LocalProduct) => {
    setInvoiceError(null);
    setCart((current) => {
      const existing = current.find((line) => line.slug === product.slug);
      if (existing) {
        const max = product.stock ?? 99;
        if (existing.quantity >= max) {
          setInvoiceError(`${product.name} only has ${max} in stock.`);
          return current;
        }
        return current.map((line) =>
          line.slug === product.slug ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [
        ...current,
        {
          slug: product.slug,
          name: product.name,
          quantity: 1,
          unitPrice: product.price === null ? "" : String(product.price),
          stock: product.stock,
        },
      ];
    });
  };

  const updateCartQuantity = (slug: string, next: number) => {
    setCart((current) =>
      current.map((line) => {
        if (line.slug !== slug) return line;
        const max = line.stock ?? 99;
        return { ...line, quantity: Math.min(max, Math.max(1, Number.isFinite(next) ? next : 1)) };
      }),
    );
  };

  const updateCartPrice = (slug: string, value: string) => {
    setInvoiceError(null);
    setCart((current) =>
      current.map((line) =>
        line.slug === slug ? { ...line, unitPrice: value.replace(/[^\d]/g, "").slice(0, 8) } : line,
      ),
    );
  };

  const submitInvoice = async () => {
    if (!selectedAccount) return;
    setInvoiceError(null);
    if (cart.length === 0) {
      setInvoiceError("Add at least one product to the credit invoice.");
      return;
    }
    for (const line of cart) {
      if (line.unitPrice.trim() === "") {
        setInvoiceError(`Enter the agreed rate for ${line.name}.`);
        return;
      }
    }
    setInvoiceBusy(true);
    try {
      const accountBefore = selectedAccount;
      const result = await window.ecd.credit.createInvoice({
        accountId: selectedAccount.id,
        items: cart.map((line) => ({
          slug: line.slug,
          quantity: line.quantity,
          unitPrice: Number.parseInt(line.unitPrice, 10) || 0,
        })),
        notes: invoiceNotes,
      });
      if (!result.ok || !result.data) {
        setInvoiceError(result.error ?? "Could not save the credit invoice.");
        await load();
        return;
      }
      const invoice = result.data;
      setInvoiceOpen(false);
      setCart([]);
      setInvoiceNotes("");
      await load();
      setSlip(
        buildSlip(
          invoice,
          { ...accountBefore, balance: accountBefore.balance + invoice.subtotal },
          true,
          false,
        ),
      );
      onToast(`Credit invoice ${invoice.reference} saved — stock reduced, syncing.`);
      onChanged();
      onSync();
    } finally {
      setInvoiceBusy(false);
    }
  };

  /* ------------------------------------------------------------- payments --- */

  const toggleItemRef = (ref: string) => {
    setSelectedItemRefs((current) =>
      current.includes(ref) ? current.filter((item) => item !== ref) : [...current, ref],
    );
  };

  const submitPayment = async () => {
    if (!selectedAccount) return;
    setPayError(null);
    const amount = Number.parseInt(payAmount.replace(/[^\d]/g, ""), 10) || 0;
    if (amount <= 0) {
      setPayError("Enter an amount above zero.");
      return;
    }
    setPayBusy(true);
    try {
      const result = await window.ecd.credit.recordPayment({
        accountId: selectedAccount.id,
        amount,
        method: payMethod,
        note: payNote,
        itemRefs: selectedItemRefs,
      });
      if (!result.ok) {
        setPayError(result.error ?? "Could not save the payment.");
        return;
      }
      const paidItems = result.data?.allocations?.map((item) => item.itemName) ?? [];
      setPayAmount("");
      setPayNote("");
      setSelectedItemRefs([]);
      await load();
      onToast(
        paidItems.length
          ? `Payment of ${formatPrice(amount)} recorded for ${selectedAccount.name} — ${[...new Set(paidItems)].join(", ")}.`
          : `Payment of ${formatPrice(amount)} recorded for ${selectedAccount.name}.`,
      );
      onChanged();
      onSync();
    } finally {
      setPayBusy(false);
    }
  };

  /* ------------------------------------------------------------ printing --- */

  const openPrintOptions = (invoice: CreditInvoice) => {
    if (!selectedAccount) return;
    setPrintFor({ invoice, account: selectedAccount });
    setIncludeUnpaid(true);
    setIncludePaid(false);
  };

  const previewSlip = () => {
    if (!printFor) return;
    setSlip(buildSlip(printFor.invoice, printFor.account, includeUnpaid, includePaid));
    setPrintFor(null);
  };

  const printSlip = async () => {
    setPrinting(true);
    try {
      await window.ecd.printPage();
    } catch {
      onToast("Could not open the print dialog.");
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Udhaar · Accounts receivable"
        title="Credit"
        description="Companies, schools and regular customers who take goods now and pay later. Credit invoices reduce stock immediately; payments can settle specific products and printed slips can show only paid or unpaid items."
        action={
          <Button onClick={() => setAccountOpen(true)}>
            <UserPlus className="size-4" /> New account
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Total outstanding
            </p>
            <Wallet className="size-4 text-clay" aria-hidden />
          </div>
          <p className="mt-2 font-display text-2xl text-forest">{formatPrice(totals.outstanding)}</p>
          <p className="mt-1 text-[0.68rem] text-muted">
            {totals.withBalance} of {activeAccounts.length} active accounts owe money
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Credit given
          </p>
          <p className="mt-2 font-display text-2xl text-forest">{formatPrice(totals.invoiced)}</p>
          <p className="mt-1 text-[0.68rem] text-muted">All active accounts</p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Payments received
          </p>
          <p className="mt-2 font-display text-2xl text-forest">{formatPrice(totals.paid)}</p>
          <p className="mt-1 text-[0.68rem] text-muted">All active accounts</p>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[21rem_1fr]">
        <Card className="h-fit overflow-hidden">
          <div className="border-b border-line px-4 py-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">
                Active accounts
              </h2>
              <span className="text-[0.68rem] text-muted">{activeAccounts.length}</span>
            </div>
            <LiveSearch
              className="mt-2.5"
              value={query}
              onChange={setQuery}
              suggestions={accountSuggestions}
              placeholder="Search accounts…"
              inputClassName="py-1.5 pr-8 pl-8 text-[0.78rem]"
            />
          </div>
          {loading ? (
            <p className="px-4 py-8 text-center text-[0.8rem] text-muted">Loading…</p>
          ) : filteredAccounts.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-[0.8rem] text-muted">
                {activeAccounts.length === 0
                  ? "No active credit accounts."
                  : "No accounts match that search."}
              </p>
              {activeAccounts.length === 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => setAccountOpen(true)}
                >
                  <Plus className="size-3.5" /> Add first account
                </Button>
              )}
            </div>
          ) : (
            <ul className="max-h-[30rem] divide-y divide-line overflow-y-auto">
              {filteredAccounts.map((account) => {
                const active = selectedAccount?.id === account.id;
                return (
                  <li key={account.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(account.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors",
                        active ? "bg-forest/8" : "hover:bg-shell/50",
                      )}
                    >
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "truncate text-[0.82rem] font-medium",
                            active ? "text-forest" : "text-ink",
                          )}
                        >
                          {account.name}
                          {account.pending && (
                            <span className="ml-1.5 inline-block size-1.5 rounded-full bg-clay align-middle" />
                          )}
                        </p>
                        <p className="truncate text-[0.66rem] text-muted">
                          {[account.contactName, account.phone].filter(Boolean).join(" · ") ||
                            "No contact"}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[0.64rem] font-medium whitespace-nowrap",
                          account.balance > 0
                            ? "border-clay/25 bg-cream text-clay"
                            : account.balance < 0
                              ? "border-moss/30 bg-moss/10 text-pine"
                              : "border-line bg-shell text-muted",
                        )}
                      >
                        {formatPrice(Math.abs(account.balance))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {selectedAccount ? (
          <div className="min-w-0 space-y-4">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-clay uppercase">
                    Credit account
                  </p>
                  <h2 className="mt-1 font-display text-2xl leading-tight break-words text-forest">
                    {selectedAccount.name}
                  </h2>
                  <p className="mt-1 text-[0.76rem] text-muted">
                    {[
                      selectedAccount.contactName,
                      selectedAccount.phone,
                      selectedAccount.address,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No contact details"}
                  </p>
                  {selectedAccount.notes && (
                    <p className="mt-1 text-[0.74rem] text-muted">{selectedAccount.notes}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[0.6rem] font-semibold tracking-[0.14em] text-muted uppercase">
                    Balance due
                  </p>
                  <p
                    className={cn(
                      "mt-1 font-display text-3xl leading-none",
                      selectedAccount.balance > 0
                        ? "text-clay"
                        : selectedAccount.balance < 0
                          ? "text-pine"
                          : "text-forest",
                    )}
                  >
                    {formatPrice(Math.abs(selectedAccount.balance))}
                  </p>
                  <p className="mt-1 text-[0.66rem] text-muted">
                    {selectedAccount.balance > 0
                      ? "Outstanding"
                      : selectedAccount.balance < 0
                        ? "Advance with us"
                        : "Settled"}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <Button onClick={() => void openInvoice()} disabled={!selectedAccount}>
                  <FileText className="size-4" /> New credit invoice
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void archiveSelectedAccount()}
                  disabled={archiving}
                >
                  {archiving ? <Spinner /> : <Archive className="size-4" />}
                  Remove account
                </Button>
                <span className="self-center text-[0.7rem] text-muted">
                  Removing hides it from active lists; invoices and history stay saved.
                </span>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2">
                <CreditCard className="size-4 text-clay" aria-hidden />
                <h2 className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">
                  Record payment received
                </h2>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-[8rem_10rem_1fr_auto]">
                <Input
                  inputMode="numeric"
                  aria-label="Payment amount"
                  value={payAmount}
                  onChange={(event) =>
                    setPayAmount(event.target.value.replace(/[^\d]/g, "").slice(0, 8))
                  }
                  placeholder="Amount (PKR)"
                  className="py-2 text-[0.8rem]"
                />
                <Select
                  aria-label="Payment method"
                  value={payMethod}
                  onChange={(event) => setPayMethod(event.target.value)}
                  className="py-2 text-[0.8rem]"
                >
                  {CREDIT_PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </Select>
                <Input
                  aria-label="Payment note"
                  value={payNote}
                  onChange={(event) => setPayNote(event.target.value)}
                  placeholder="Note (month-end settlement, cheque no…)"
                  className="py-2 text-[0.8rem]"
                />
                <Button onClick={() => void submitPayment()} disabled={payBusy}>
                  {payBusy && <Spinner />}
                  Record payment
                </Button>
              </div>

              {selectedAccount.balance > 0 && (
                <button
                  type="button"
                  onClick={() => setPayAmount(String(Math.round(selectedAccount.balance)))}
                  className="mt-2 text-[0.7rem] font-medium text-forest underline decoration-forest/30 underline-offset-2 hover:text-clay"
                >
                  Pay full balance · {formatPrice(selectedAccount.balance)}
                </button>
              )}

              {outstandingItems.length > 0 && (
                <div className="mt-3 rounded-xl border border-line bg-cream/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[0.7rem] font-medium text-forest">
                      Pay specific products <span className="font-normal text-muted">(optional)</span>
                    </p>
                    <div className="flex items-center gap-2">
                      {selectedItemRefs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPayAmount(String(selectedDue))}
                          className="rounded-full border border-line bg-white px-2.5 py-1 text-[0.65rem] font-medium text-forest hover:border-forest/30"
                        >
                          Use selected total · {formatPrice(selectedDue)}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedItemRefs([])}
                        className="text-[0.65rem] text-muted hover:text-clay"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-[0.64rem] leading-relaxed text-muted">
                    Tick the products this payment is for (e.g. Pink Tower only). Leave unticked to
                    pay the oldest unpaid products first. Extra money settles other unpaid products
                    oldest-first; only a true overpayment becomes account advance.
                  </p>
                  <div className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1">
                    {outstandingItems.map((item) => {
                      const checked = selectedItemRefs.includes(item.ref);
                      return (
                        <label
                          key={`${item.invoiceId}-${item.ref}`}
                          className={cn(
                            "flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[0.74rem] transition-colors",
                            checked
                              ? "border-forest/35 bg-white"
                              : "border-transparent hover:bg-white/70",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItemRef(item.ref)}
                            className="mt-0.5 size-3.5 shrink-0 accent-[#1b3a2c]"
                          />
                          <span className="min-w-0 flex-1 leading-snug">
                            <span className="font-medium text-ink">{item.name}</span>
                            <span className="text-muted">
                              {" "}
                              · {item.invoiceReference} · {item.quantity} ×{" "}
                              {formatPrice(item.unitPrice)}
                            </span>
                          </span>
                          <span className="shrink-0 font-medium text-clay">
                            {formatPrice(item.due)} due
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {payError && (
                <p role="alert" className="mt-2 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.76rem] text-clay">
                  {payError}
                </p>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <h2 className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">
                  Credit invoices · {accountInvoices.length}
                </h2>
              </div>
              {accountInvoices.length === 0 ? (
                <p className="px-5 py-8 text-center text-[0.8rem] text-muted">
                  No credit invoices yet. Create one to hand over goods without payment and print the
                  slip.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {accountInvoices.map((invoice) => {
                    const remaining = invoice.items.reduce((sum, item) => sum + itemDue(item), 0);
                    return (
                      <li key={invoice.id} className="px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-[0.86rem] font-medium text-ink">
                                {invoice.reference}
                              </p>
                              {invoice.pending ? (
                                <span className="rounded-full border border-clay/25 bg-cream px-2 py-0.5 text-[0.62rem] font-medium text-clay">
                                  Waiting to sync
                                </span>
                              ) : (
                                <CheckCircle2 className="size-3.5 text-moss" aria-hidden />
                              )}
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[0.62rem] font-medium",
                                  remaining > 0
                                    ? "border-clay/25 bg-cream text-clay"
                                    : "border-moss/30 bg-moss/10 text-pine",
                                )}
                              >
                                {remaining > 0 ? `${formatPrice(remaining)} to pay` : "Paid"}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[0.68rem] text-muted">
                              {formatDateTime(invoice.createdAt)}
                              {invoice.worker ? ` · ${invoice.worker}` : ""}
                            </p>
                            <ul className="mt-2 space-y-1">
                              {invoice.items.map((item, index) => {
                                const status = itemStatus(item);
                                const due = itemDue(item);
                                return (
                                  <li
                                    key={item.id ?? `${invoice.id}-${index}`}
                                    className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[0.78rem]"
                                  >
                                    <span className="min-w-0 text-ink">
                                      {item.quantity} × {item.name}{" "}
                                      <span className="text-muted">
                                        @ {formatPrice(item.unitPrice)}
                                      </span>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                      <span
                                        className={cn(
                                          "rounded-full border px-1.5 py-0.5 text-[0.6rem] font-medium",
                                          status === "Paid"
                                            ? "border-moss/30 bg-moss/10 text-pine"
                                            : status === "Partial"
                                              ? "border-clay/25 bg-cream text-clay"
                                              : "border-clay/25 bg-blush/30 text-clay",
                                        )}
                                      >
                                        {status}
                                      </span>
                                      {due > 0 && (
                                        <span className="font-medium text-clay">
                                          {formatPrice(due)} due
                                        </span>
                                      )}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                            {invoice.notes && (
                              <p className="mt-1.5 text-[0.72rem] text-muted">{invoice.notes}</p>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <p className="font-display text-xl text-forest">
                              {formatPrice(invoice.subtotal)}
                            </p>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openPrintOptions(invoice)}
                            >
                              <Printer className="size-3.5" /> Print slip
                            </Button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <h2 className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">
                  Payments received · {accountPayments.length}
                </h2>
              </div>
              {accountPayments.length === 0 ? (
                <p className="px-5 py-8 text-center text-[0.8rem] text-muted">
                  No payments recorded for this account yet.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {accountPayments.map((payment) => (
                    <li
                      key={payment.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-5 py-3"
                    >
                      <div>
                        <p className="text-[0.8rem] font-medium text-ink">
                          {payment.method}
                          {payment.note ? ` · ${payment.note}` : ""}
                          {payment.pending && (
                            <span className="ml-1.5 rounded-full border border-clay/25 bg-cream px-2 py-0.5 text-[0.6rem] font-medium text-clay">
                              Waiting to sync
                            </span>
                          )}
                        </p>
                        <p className="text-[0.68rem] text-muted">
                          {formatDateTime(payment.createdAt)}
                          {payment.worker ? ` · ${payment.worker}` : ""}
                        </p>
                        {payment.allocations.length > 0 && (
                          <p className="mt-1 text-[0.7rem] text-muted">
                            For:{" "}
                            {payment.allocations
                              .map((allocation) => `${allocation.itemName} (${formatPrice(allocation.amount)})`)
                              .join(", ")}
                          </p>
                        )}
                      </div>
                      <p className="font-medium text-pine">− {formatPrice(payment.amount)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : (
          <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Wallet className="size-10 text-muted/40" aria-hidden />
            <p className="mt-3 font-display text-xl text-forest">No active credit account selected</p>
            <p className="mt-1 max-w-sm text-[0.8rem] leading-relaxed text-muted">
              Add a company, school or regular customer to start giving goods on credit and printing
              slips.
            </p>
            <Button className="mt-4" onClick={() => setAccountOpen(true)}>
              <UserPlus className="size-4" /> New account
            </Button>
          </Card>
        )}
      </div>

      {/* New account modal */}
      <Modal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title="New credit account"
        subtitle="A company, school or regular customer who pays later."
        footer={
          <>
            <Button variant="outline" onClick={() => setAccountOpen(false)} disabled={accountBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitAccount()} disabled={accountBusy}>
              {accountBusy && <Spinner />}
              Save account
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company / customer name" className="sm:col-span-2">
            <Input
              value={accountForm.name}
              onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })}
              placeholder="e.g. Al-Noor School Gilgit"
              autoFocus
            />
          </Field>
          <Field label="Contact person">
            <Input
              value={accountForm.contactName}
              onChange={(event) =>
                setAccountForm({ ...accountForm, contactName: event.target.value })
              }
              placeholder="e.g. Sir Imran"
            />
          </Field>
          <Field label="Phone">
            <Input
              value={accountForm.phone}
              onChange={(event) => setAccountForm({ ...accountForm, phone: event.target.value })}
              placeholder="03xx-xxxxxxx"
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <Input
              value={accountForm.address}
              onChange={(event) => setAccountForm({ ...accountForm, address: event.target.value })}
              placeholder="Area / city"
            />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={accountForm.notes}
              onChange={(event) => setAccountForm({ ...accountForm, notes: event.target.value })}
              placeholder="Pays at month end, discount %, etc."
            />
          </Field>
        </div>
        {accountError && (
          <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
            {accountError}
          </p>
        )}
      </Modal>

      {/* New credit invoice modal */}
      <Modal
        open={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        wide
        title={`Credit invoice · ${selectedAccount?.name ?? ""}`}
        subtitle="Goods handed over now without payment. Stock is reduced immediately."
        footer={
          <>
            <p className="mr-auto font-display text-xl text-forest">{formatPrice(cartTotal)}</p>
            <Button variant="outline" onClick={() => setInvoiceOpen(false)} disabled={invoiceBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitInvoice()} disabled={invoiceBusy || cart.length === 0}>
              {invoiceBusy && <Spinner />}
              Save credit invoice
            </Button>
          </>
        }
      >
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <LiveSearch
              value={productQuery}
              onChange={setProductQuery}
              suggestions={productSuggestions}
              placeholder="Search products by name, SKU or slug…"
            />
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
              {filteredProducts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-[0.8rem] text-muted">
                  No in-stock products match.
                </p>
              ) : (
                filteredProducts.map((product) => {
                  const inCart = cart.find((line) => line.slug === product.slug);
                  return (
                    <button
                      key={product.slug}
                      type="button"
                      onClick={() => addProduct(product)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                        inCart
                          ? "border-forest/35 bg-shell/50"
                          : "border-line bg-white/60 hover:border-forest/30 hover:bg-white",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="relative size-9 shrink-0 overflow-hidden rounded-lg border border-line bg-white">
                          {product.images[0] ? (
                            <img
                              src={imageUrl(serverUrl, product.images[0])}
                              alt=""
                              className="size-full object-contain p-0.5"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[0.8rem] font-medium text-ink">
                            {product.name}
                          </p>
                          <p className="truncate text-[0.66rem] text-muted">
                            {product.stock === null ? "Untracked" : `${product.stock} left`} ·{" "}
                            {product.price === null ? "Set rate" : formatPrice(product.price)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full",
                          inCart ? "bg-forest text-cream" : "bg-shell text-forest",
                        )}
                      >
                        {inCart ? (
                          <span className="text-[0.66rem] font-semibold">{inCart.quantity}</span>
                        ) : (
                          <Plus className="size-3.5" aria-hidden />
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <p className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">
              Items on this invoice
            </p>
            {cart.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-8 text-center text-[0.8rem] text-muted">
                Pick products on the left and set the agreed rate for each.
              </p>
            ) : (
              <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                {cart.map((line) => (
                  <li key={line.slug} className="rounded-xl border border-line bg-white/70 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 text-[0.8rem] font-medium text-ink">
                        {line.name}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((current) => current.filter((item) => item.slug !== line.slug))
                        }
                        aria-label={`Remove ${line.name}`}
                        className="rounded-full p-1 text-muted hover:bg-blush/50 hover:text-clay"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(line.slug, line.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="flex size-7 items-center justify-center rounded-full border border-line bg-white text-forest hover:bg-shell"
                        >
                          <Minus className="size-3" />
                        </button>
                        <input
                          aria-label={`Quantity for ${line.name}`}
                          inputMode="numeric"
                          value={line.quantity}
                          onChange={(event) =>
                            updateCartQuantity(
                              line.slug,
                              Number.parseInt(event.target.value.replace(/\D/g, ""), 10) || 1,
                            )
                          }
                          className="w-9 rounded-lg border border-line bg-white py-1 text-center text-[0.78rem] text-ink outline-none focus:border-forest"
                        />
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(line.slug, line.quantity + 1)}
                          aria-label="Increase quantity"
                          className="flex size-7 items-center justify-center rounded-full border border-line bg-white text-forest hover:bg-shell"
                        >
                          <Plus className="size-3" />
                        </button>
                        {line.stock !== null && (
                          <span className="ml-1 text-[0.64rem] text-muted">of {line.stock}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[0.72rem] text-muted">₨</span>
                        <input
                          aria-label={`Rate for ${line.name}`}
                          inputMode="numeric"
                          value={line.unitPrice}
                          onChange={(event) => updateCartPrice(line.slug, event.target.value)}
                          placeholder="Rate"
                          className="w-20 rounded-lg border border-line bg-white px-2 py-1 text-right text-[0.78rem] text-ink outline-none focus:border-forest"
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <Field label="Note on invoice (optional)" className="mt-3">
              <Input
                value={invoiceNotes}
                onChange={(event) => setInvoiceNotes(event.target.value)}
                placeholder="Delivery taken by, due date…"
              />
            </Field>

            {invoiceError && (
              <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
                {invoiceError}
              </p>
            )}

            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <span className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">
                Invoice total
              </span>
              <span className="font-display text-2xl text-forest">{formatPrice(cartTotal)}</span>
            </div>
          </div>
        </div>
      </Modal>

      {/* Print options: choose paid / unpaid product lines before printing */}
      <Modal
        open={Boolean(printFor)}
        onClose={() => setPrintFor(null)}
        title="Print invoice slip"
        subtitle={
          printFor
            ? `${printFor.invoice.reference} · ${printFor.account.name}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setPrintFor(null)}>
              Cancel
            </Button>
            <Button
              onClick={previewSlip}
              disabled={!includeUnpaid && !includePaid}
            >
              <Printer className="size-3.5" /> Open print preview
            </Button>
          </>
        }
      >
        {printFor && (
          <div className="space-y-3">
            <p className="text-[0.8rem] leading-relaxed text-muted">
              Choose which products this slip should show. Tick only unpaid products to hand the
              customer a list of what they still need to pay, or include paid products for a full
              record.
            </p>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-white/70 p-3.5">
              <input
                type="checkbox"
                checked={includeUnpaid}
                onChange={(event) => setIncludeUnpaid(event.target.checked)}
                className="mt-0.5 size-4 accent-[#1b3a2c]"
              />
              <span>
                <span className="block text-[0.82rem] font-medium text-ink">
                  Include unpaid / partial products (still to pay)
                </span>
                <span className="mt-0.5 block text-[0.7rem] text-muted">
                  {printFor.invoice.items
                    .filter((item) => itemDue(item) > 0)
                    .map((item) => item.name)
                    .join(", ") || "None outstanding"}
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-white/70 p-3.5">
              <input
                type="checkbox"
                checked={includePaid}
                onChange={(event) => setIncludePaid(event.target.checked)}
                className="mt-0.5 size-4 accent-[#1b3a2c]"
              />
              <span>
                <span className="block text-[0.82rem] font-medium text-ink">
                  Include paid products
                </span>
                <span className="mt-0.5 block text-[0.7rem] text-muted">
                  {printFor.invoice.items
                    .filter((item) => itemDue(item) <= 0)
                    .map((item) => item.name)
                    .join(", ") || "None fully paid yet"}
                </span>
              </span>
            </label>
            {!includeUnpaid && !includePaid && (
              <p className="rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
                Select at least one group of products to include on the slip.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Printable invoice slip */}
      {slip && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-forest/45 p-4 backdrop-blur-sm sm:p-8">
          <div className="w-full max-w-2xl">
            <div className="mb-2 flex items-center justify-end gap-2 print:hidden">
              <Button variant="outline" size="sm" onClick={() => setSlip(null)}>
                <X className="size-3.5" /> Close
              </Button>
              <Button size="sm" onClick={() => void printSlip()} disabled={printing}>
                {printing ? <Spinner /> : <Printer className="size-3.5" />}
                Print slip
              </Button>
            </div>
            <div className="print-slip rounded-2xl border border-line bg-white p-6 text-ink shadow-2xl sm:p-8">
              <div className="flex items-start justify-between gap-4 border-b border-neutral-300 pb-4">
                <div>
                  <p className="font-display text-2xl font-semibold text-forest">ECD World</p>
                  <p className="mt-0.5 text-[0.72rem] text-neutral-600">
                    Montessori materials · Jutial, Gilgit, Gilgit-Baltistan
                  </p>
                  <p className="text-[0.72rem] text-neutral-600">
                    +92 342 5061404 · shams.hunzai49@gmail.com
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-neutral-500 uppercase">
                    Credit invoice
                  </p>
                  <p className="mt-1 text-[0.95rem] font-semibold text-neutral-900">
                    {slip.invoice.reference}
                  </p>
                  <p className="mt-1 text-[0.72rem] text-neutral-600">
                    {formatDateTime(slip.invoice.createdAt)}
                  </p>
                  {slip.invoice.pending && (
                    <p className="mt-1 text-[0.66rem] font-medium text-amber-700">
                      Pending sync — official number assigned automatically
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-neutral-500 uppercase">
                    Customer
                  </p>
                  <p className="mt-1 text-[0.95rem] font-semibold text-neutral-900">
                    {slip.account.name}
                  </p>
                  {(slip.account.contactName || slip.account.phone) && (
                    <p className="text-[0.76rem] text-neutral-600">
                      {[slip.account.contactName, slip.account.phone].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {slip.account.address && (
                    <p className="text-[0.76rem] text-neutral-600">{slip.account.address}</p>
                  )}
                </div>
                <div className="text-right text-[0.76rem] text-neutral-600">
                  <p>Recorded by: {slip.invoice.worker || "Shop"}</p>
                  <p>Payment: on account (credit)</p>
                  <p className="mt-0.5 text-[0.68rem] font-medium text-neutral-700">
                    Showing {slip.items.length} of {slip.allCount} products ·{" "}
                    {slip.includeUnpaid && slip.includePaid
                      ? "paid + unpaid"
                      : slip.includeUnpaid
                        ? "unpaid only"
                        : "paid only"}
                  </p>
                </div>
              </div>

              <table className="mt-5 w-full border-collapse text-left text-[0.8rem]">
                <thead>
                  <tr className="border-b-2 border-neutral-800 text-[0.64rem] tracking-[0.1em] text-neutral-600 uppercase">
                    <th className="py-2 pr-2 font-semibold">Item</th>
                    <th className="w-12 py-2 text-center font-semibold">Qty</th>
                    <th className="w-20 py-2 text-right font-semibold">Rate</th>
                    <th className="w-24 py-2 text-right font-semibold">Amount</th>
                    <th className="w-20 py-2 text-center font-semibold">Status</th>
                    <th className="w-24 py-2 text-right font-semibold">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {slip.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-5 text-center text-neutral-500">
                        No products match the selected print options.
                      </td>
                    </tr>
                  ) : (
                    slip.items.map((item, index) => (
                      <tr key={item.id ?? `${item.ref}-${index}`} className="border-b border-neutral-200">
                        <td className="py-2 pr-2">{item.name}</td>
                        <td className="py-2 text-center">{item.quantity}</td>
                        <td className="py-2 text-right">{formatPrice(item.unitPrice)}</td>
                        <td className="py-2 text-right">{formatPrice(item.amount)}</td>
                        <td className="py-2 text-center text-[0.7rem] font-medium">
                          {itemStatus(item)}
                        </td>
                        <td className="py-2 text-right font-medium">
                          {item.due > 0 ? formatPrice(item.due) : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div className="mt-4 flex justify-end">
                <div className="w-full max-w-xs space-y-1.5 text-[0.82rem]">
                  <div className="flex justify-between border-b border-neutral-200 pb-1.5">
                    <span className="text-neutral-600">Invoice total</span>
                    <span className="font-medium">{formatPrice(slip.invoice.subtotal)}</span>
                  </div>
                  <div className="flex justify-between border-b border-neutral-200 pb-1.5">
                    <span className="text-neutral-600">Paid to date</span>
                    <span>{formatPrice(slip.invoicePaid)}</span>
                  </div>
                  <div className="flex justify-between pt-0.5 text-[1rem] font-semibold text-forest">
                    <span>Still to pay on this invoice</span>
                    <span>{formatPrice(slip.invoiceDue)}</span>
                  </div>
                  <div className="flex justify-between border-t border-neutral-200 pt-1.5 text-[0.74rem] text-neutral-600">
                    <span>Account balance (all invoices)</span>
                    <span>{formatPrice(Math.abs(slip.accountBalance))}{slip.accountBalance < 0 ? " advance" : ""}</span>
                  </div>
                </div>
              </div>

              {slip.invoice.notes && (
                <p className="mt-3 text-[0.74rem] text-neutral-600">Note: {slip.invoice.notes}</p>
              )}

              <div className="mt-8 grid grid-cols-2 gap-8 text-[0.72rem] text-neutral-600">
                <div className="border-t border-neutral-400 pt-1.5">Customer signature</div>
                <div className="border-t border-neutral-400 pt-1.5">For ECD World</div>
              </div>
              <p className="mt-4 text-center text-[0.66rem] text-neutral-500">
                Goods remain the property of ECD World until paid in full. Thank you for your
                business.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
