import type { OwnerCreditAccount } from "@/lib/owner-stats";
import {
  ownerArchiveCreditAccountAction,
  ownerRecordCreditPaymentAction,
} from "@/lib/owner-actions";
import { formatDateTime, formatPrice } from "@/lib/owner-format";
import { CreditMethodPicker } from "@/components/owner/credit-method-picker";
import { cn } from "@/lib/utils";
import { ArchiveRestore, Wallet } from "lucide-react";

function itemStatus(due: number, paidAmount: number) {
  if (due <= 0) return "Paid";
  if (paidAmount > 0) return "Partial";
  return "Unpaid";
}

function ActiveAccount({
  account,
  paymentMethods,
}: {
  account: OwnerCreditAccount;
  paymentMethods: string[];
}) {
  const outstandingItems = account.invoices.flatMap((invoice) =>
    invoice.items
      .filter((item) => item.due > 0)
      .map((item) => ({ ...item, reference: invoice.reference })),
  );

  return (
    <li className="rounded-xl border border-line bg-cream/40 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[0.84rem] font-medium text-ink">{account.name}</p>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[0.64rem] font-medium",
                account.balance > 0
                  ? "border-clay/25 bg-cream text-clay"
                  : account.balance < 0
                    ? "border-moss/30 bg-moss/10 text-pine"
                    : "border-line bg-shell text-muted",
              )}
            >
              {account.balance > 0
                ? `Owes ${formatPrice(account.balance)}`
                : account.balance < 0
                  ? `Advance ${formatPrice(-account.balance)}`
                  : "Settled"}
            </span>
          </div>
          <p className="mt-0.5 text-[0.7rem] text-muted">
            {[account.contactName, account.phone].filter(Boolean).join(" · ") || "No contact"} · Given{" "}
            {formatPrice(account.invoiced)} · Paid {formatPrice(account.paid)}
          </p>
        </div>
        <form action={ownerArchiveCreditAccountAction}>
          <input type="hidden" name="accountId" value={account.id} />
          <input type="hidden" name="archived" value="1" />
          <button
            type="submit"
            title="End the contract and hide this account. Invoices and history stay saved."
            className="cursor-pointer rounded-full border border-line bg-white/70 px-2.5 py-1 text-[0.66rem] font-medium text-muted transition-colors hover:border-clay/30 hover:text-clay"
          >
            Remove
          </button>
        </form>
      </div>

      {(account.invoices.length > 0 || account.payments.length > 0) && (
        <details className="group mt-2.5 border-t border-line pt-2.5">
          <summary className="cursor-pointer list-none text-[0.72rem] font-medium text-forest marker:hidden">
            Invoices &amp; payments · {account.invoices.length} invoice
            {account.invoices.length === 1 ? "" : "s"} · {account.payments.length} payment
            {account.payments.length === 1 ? "" : "s"}
            <span className="ml-1.5 text-muted group-open:hidden">＋</span>
            <span className="ml-1.5 hidden text-muted group-open:inline">−</span>
          </summary>
          <div className="mt-2 space-y-2">
            {account.invoices.map((invoice) => (
              <div key={invoice.id} className="rounded-lg border border-line bg-white/80 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[0.76rem] font-medium text-forest">
                    {invoice.reference}
                  </span>
                  <span className="text-[0.72rem] text-muted">
                    {formatDateTime(invoice.createdAt)} · total {formatPrice(invoice.subtotal)} ·{" "}
                    <span className={invoice.remaining > 0 ? "text-clay" : "text-pine"}>
                      {invoice.remaining > 0 ? `${formatPrice(invoice.remaining)} to pay` : "Paid"}
                    </span>
                  </span>
                </div>
                <ul className="mt-1.5 space-y-1">
                  {invoice.items.map((item) => {
                    const status = itemStatus(item.due, item.paidAmount);
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-x-2 text-[0.72rem]"
                      >
                        <span className="text-ink">
                          {item.quantity} × {item.name}{" "}
                          <span className="text-muted">@ {formatPrice(item.unitPrice)}</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "rounded-full border px-1.5 py-0.5 text-[0.58rem] font-medium",
                              status === "Paid"
                                ? "border-moss/30 bg-moss/10 text-pine"
                                : status === "Partial"
                                  ? "border-clay/25 bg-cream text-clay"
                                  : "border-clay/25 bg-blush/30 text-clay",
                            )}
                          >
                            {status}
                          </span>
                          {item.due > 0 && (
                            <span className="font-medium text-clay">
                              {formatPrice(item.due)} due
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            {account.payments.length > 0 && (
              <ul className="space-y-1">
                {account.payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-x-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-[0.7rem]"
                  >
                    <span className="text-ink">
                      <span className="font-medium text-pine">+ {formatPrice(payment.amount)}</span>{" "}
                      · {payment.method}
                      {payment.allocations.length > 0
                        ? ` · for ${payment.allocations.map((a) => a.itemName).join(", ")}`
                        : " · advance"}
                    </span>
                    <span className="text-muted">
                      {formatDateTime(payment.createdAt)}
                      {payment.worker ? ` · ${payment.worker}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      )}

      {outstandingItems.length > 0 && (
        <form
          action={ownerRecordCreditPaymentAction}
          className="mt-2.5 rounded-xl border border-line bg-white/70 p-2.5"
        >
          <input type="hidden" name="accountId" value={account.id} />
          <p className="text-[0.66rem] font-semibold tracking-[0.12em] text-muted uppercase">
            Record payment
          </p>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-[7.5rem_8.5rem_1fr_auto]">
            <input
              name="amount"
              inputMode="numeric"
              required
              placeholder="Amount (PKR)"
              aria-label={`Payment amount for ${account.name}`}
              className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[0.74rem] text-ink focus:border-forest focus:outline-none"
            />
            <CreditMethodPicker
              methods={paymentMethods}
              initial={paymentMethods[0]}
              accountName={account.name}
            />
            <input
              name="note"
              placeholder="Note (optional)"
              aria-label={`Payment note for ${account.name}`}
              className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[0.74rem] text-ink focus:border-forest focus:outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-forest px-3.5 py-1.5 text-[0.72rem] font-medium text-cream transition-colors hover:bg-pine"
            >
              Record payment
            </button>
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-[0.68rem] font-medium text-forest">
              Pay specific products (optional) · {outstandingItems.length} unsettled
            </summary>
            <p className="mt-1 text-[0.64rem] leading-relaxed text-muted">
              Tick the product lines this payment is for (e.g. Pink Tower only). Leave all unticked
              to settle the oldest unpaid products first. Extra money settles other unpaid products
              oldest-first, and only a true overpayment becomes account advance.
            </p>
            <div className="mt-1.5 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-line bg-cream/50 p-2">
              {outstandingItems.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-start gap-2 text-[0.72rem] text-ink"
                >
                  <input
                    type="checkbox"
                    name="itemRefs"
                    value={item.itemRef}
                    className="mt-0.5 size-3.5 shrink-0 accent-[#1b3a2c]"
                  />
                  <span className="leading-snug">
                    {item.name} · {item.reference}{" "}
                    <span className="text-clay">· {formatPrice(item.due)} due</span>
                  </span>
                </label>
              ))}
            </div>
          </details>
        </form>
      )}
    </li>
  );
}

export function OwnerCreditPanel({
  accounts,
  totals,
  paymentMethods,
  standalone = false,
  emptyText,
}: {
  accounts: OwnerCreditAccount[];
  totals: {
    outstanding: number;
    advances: number;
    invoiced: number;
    paid: number;
    accounts: number;
    archived: number;
    withBalance: number;
  };
  paymentMethods: string[];
  standalone?: boolean;
  emptyText?: string;
}) {
  const active = accounts.filter((account) => !account.archived);
  const archived = accounts.filter((account) => account.archived);

  return (
    <section
      id="credit"
      className={cn(
        "flex flex-col",
        !standalone && "rounded-2xl border border-line bg-white/70 p-4 sm:p-5",
      )}
    >
      {!standalone && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[0.62rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Credit · Udhaar
            </p>
            <h2 className="mt-0.5 font-display text-xl leading-tight text-forest">
              Company &amp; school credit
            </h2>
          </div>
          <Wallet className="size-5 text-clay" aria-hidden />
        </div>
      )}

      {!standalone && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-line bg-cream/50 px-2 py-2">
            <p className="text-[0.58rem] font-semibold tracking-[0.1em] text-muted uppercase">
              Outstanding
            </p>
            <p className="mt-0.5 font-display text-lg text-clay">
              {formatPrice(totals.outstanding)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-cream/50 px-2 py-2">
            <p className="text-[0.58rem] font-semibold tracking-[0.1em] text-muted uppercase">
              Credit given
            </p>
            <p className="mt-0.5 font-display text-lg text-forest">{formatPrice(totals.invoiced)}</p>
          </div>
          <div className="rounded-xl border border-line bg-cream/50 px-2 py-2">
            <p className="text-[0.58rem] font-semibold tracking-[0.1em] text-muted uppercase">
              Received
            </p>
            <p className="mt-0.5 font-display text-lg text-pine">{formatPrice(totals.paid)}</p>
          </div>
        </div>
      )}

      {active.length === 0 ? (
        <p
          className={cn(
            "rounded-xl border border-dashed border-line px-4 py-8 text-center text-[0.78rem] leading-relaxed text-muted",
            !standalone && "mt-4",
          )}
        >
          {emptyText ??
            "No active credit accounts. Create a company or school in the desktop app's Credit page, then credit invoices and payments show up here."}
        </p>
      ) : (
        <ul
          className={cn(
            "space-y-2.5",
            !standalone && "mt-3 max-h-[28rem] overflow-y-auto pr-1",
          )}
        >
          {active.map((account) => (
            <ActiveAccount key={account.id} account={account} paymentMethods={paymentMethods} />
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-[0.7rem] font-medium text-muted">
            Removed accounts · {archived.length} (history kept)
          </summary>
          <ul className="mt-2 space-y-1.5">
            {archived.map((account) => (
              <li
                key={account.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-cream/50 px-3 py-2 text-[0.72rem]"
              >
                <span className="text-muted">
                  <span className="font-medium text-ink">{account.name}</span> · balance{" "}
                  {formatPrice(account.balance)}
                </span>
                <form action={ownerArchiveCreditAccountAction}>
                  <input type="hidden" name="accountId" value={account.id} />
                  <input type="hidden" name="archived" value="0" />
                  <button
                    type="submit"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[0.66rem] font-medium text-forest transition-colors hover:border-forest/30"
                  >
                    <ArchiveRestore className="size-3" aria-hidden /> Restore
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
