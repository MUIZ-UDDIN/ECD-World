import { Search, Wallet } from "lucide-react";
import { ExportLink } from "@/components/owner/ui";
import { ownerRecordCreditPaymentAction } from "@/lib/owner-actions";
import { formatDateTime, formatPrice } from "@/lib/owner-format";
import { getOwnerCredit } from "@/lib/owner-stats";
import { CREDIT_PAYMENT_METHODS } from "@/lib/ledger";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OwnerCreditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const data = await getOwnerCredit({ q });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            Udhaar · Accounts receivable
          </p>
          <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Credit
          </h1>
          <p className="mt-1.5 max-w-xl text-[0.84rem] text-muted">
            Companies, schools and regular customers who take goods now and pay later. Credit
            invoices reduce stock immediately; payments settle the account whenever they pay.
          </p>
        </div>
        <ExportLink href="/api/owner/export?type=credit" />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Outstanding
            </p>
            <Wallet className="size-4 text-clay" aria-hidden />
          </div>
          <p className="mt-2.5 font-display text-[1.6rem] leading-none text-forest sm:text-[1.85rem]">
            {formatPrice(data.totals.outstanding)}
          </p>
          <p className="mt-2 text-[0.7rem] text-muted">
            {data.totals.withBalance} {data.totals.withBalance === 1 ? "account" : "accounts"} with a
            balance
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Credit given
          </p>
          <p className="mt-2.5 font-display text-[1.6rem] leading-none text-forest sm:text-[1.85rem]">
            {formatPrice(data.totals.invoiced)}
          </p>
          <p className="mt-2 text-[0.7rem] text-muted">All credit invoices</p>
        </div>
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Payments received
          </p>
          <p className="mt-2.5 font-display text-[1.6rem] leading-none text-forest sm:text-[1.85rem]">
            {formatPrice(data.totals.paid)}
          </p>
          <p className="mt-2 text-[0.7rem] text-muted">All settlements</p>
        </div>
        <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
          <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Advance / overpaid
          </p>
          <p className="mt-2.5 font-display text-[1.6rem] leading-none text-forest sm:text-[1.85rem]">
            {formatPrice(data.totals.advances)}
          </p>
          <p className="mt-2 text-[0.7rem] text-muted">
            {data.totals.accounts} {data.totals.accounts === 1 ? "account" : "accounts"} total
          </p>
        </div>
      </div>

      <form action="/owner/credit" className="mt-5 flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search credit accounts</span>
          <Search
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search by company, contact, phone or invoice number…"
            className="w-full rounded-full border border-line bg-white/70 py-2.5 pr-4 pl-10 text-[0.84rem] focus:border-forest focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-forest hover:border-forest/30"
        >
          Search
        </button>
      </form>

      {data.accounts.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
          <p className="font-display text-xl text-forest">
            {q ? "No credit accounts match that search" : "No credit accounts yet"}
          </p>
          <p className="mx-auto mt-2 max-w-md text-[0.82rem] leading-relaxed text-muted">
            On the desktop app open <strong>Credit</strong>, add the company or customer, then create
            a credit invoice for the goods they took. Print the slip for them to sign.
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {data.accounts.map((account) => (
            <li
              key={account.id}
              className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl leading-tight text-forest">{account.name}</h2>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium",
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
                  <p className="mt-1 text-[0.76rem] text-muted">
                    {[account.contactName, account.phone, account.address].filter(Boolean).join(" · ") ||
                      "No contact details"}
                  </p>
                  <p className="mt-1 text-[0.7rem] text-muted">
                    Invoiced {formatPrice(account.invoiced)} · Paid {formatPrice(account.paid)} ·{" "}
                    {account.invoices.length} {account.invoices.length === 1 ? "invoice" : "invoices"}
                    {" · "}
                    {account.payments.length}{" "}
                    {account.payments.length === 1 ? "payment" : "payments"}
                  </p>
                </div>
                <form
                  action={ownerRecordCreditPaymentAction}
                  className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
                >
                  <input type="hidden" name="accountId" value={account.id} />
                  <input
                    name="amount"
                    inputMode="numeric"
                    required
                    placeholder="Amount (PKR)"
                    aria-label={`Payment amount for ${account.name}`}
                    className="w-32 rounded-xl border border-line bg-white/80 px-3 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
                  />
                  <select
                    name="method"
                    aria-label={`Payment method for ${account.name}`}
                    className="rounded-xl border border-line bg-white/80 px-2.5 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
                  >
                    {CREDIT_PAYMENT_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                  <input
                    name="note"
                    placeholder="Note (optional)"
                    aria-label={`Payment note for ${account.name}`}
                    className="w-36 rounded-xl border border-line bg-white/80 px-3 py-2 text-[0.78rem] text-ink focus:border-forest focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-forest px-4 py-2 text-[0.76rem] font-medium text-cream transition-colors hover:bg-pine"
                  >
                    Record payment
                  </button>
                </form>
              </div>

              {(account.invoices.length > 0 || account.payments.length > 0) && (
                <details className="group mt-3 border-t border-line pt-3">
                  <summary className="cursor-pointer list-none text-[0.76rem] font-medium text-forest marker:hidden">
                    View invoices &amp; payments
                    <span className="ml-1.5 text-muted group-open:hidden">＋</span>
                    <span className="ml-1.5 hidden text-muted group-open:inline">−</span>
                  </summary>
                  <div className="mt-3 grid gap-4 lg:grid-cols-2">
                    <div>
                      <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
                        Credit invoices
                      </p>
                      {account.invoices.length === 0 ? (
                        <p className="mt-2 text-[0.78rem] text-muted">No invoices yet.</p>
                      ) : (
                        <ul className="mt-2 space-y-2">
                          {account.invoices.map((invoice) => (
                            <li
                              key={invoice.id}
                              className="rounded-xl border border-line bg-cream/50 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[0.8rem] font-medium text-forest">
                                  {invoice.reference}
                                </span>
                                <span className="text-[0.82rem] font-medium text-ink">
                                  {formatPrice(invoice.subtotal)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[0.68rem] text-muted">
                                {formatDateTime(invoice.createdAt)}
                                {invoice.worker ? ` · ${invoice.worker}` : ""}
                              </p>
                              <p className="mt-1 text-[0.74rem] leading-snug text-ink">
                                {invoice.items
                                  .map((item) => `${item.quantity} × ${item.name}`)
                                  .join(", ")}
                              </p>
                              {invoice.notes && (
                                <p className="mt-1 text-[0.7rem] text-muted">{invoice.notes}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <p className="text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
                        Payments
                      </p>
                      {account.payments.length === 0 ? (
                        <p className="mt-2 text-[0.78rem] text-muted">No payments yet.</p>
                      ) : (
                        <ul className="mt-2 space-y-2">
                          {account.payments.map((payment) => (
                            <li
                              key={payment.id}
                              className="flex items-start justify-between gap-2 rounded-xl border border-line bg-cream/50 p-3"
                            >
                              <div>
                                <p className="text-[0.8rem] font-medium text-forest">
                                  {payment.method}
                                  {payment.note ? ` · ${payment.note}` : ""}
                                </p>
                                <p className="mt-0.5 text-[0.68rem] text-muted">
                                  {formatDateTime(payment.createdAt)}
                                  {payment.worker ? ` · ${payment.worker}` : ""}
                                </p>
                              </div>
                              <span className="text-[0.82rem] font-medium text-pine">
                                − {formatPrice(payment.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
