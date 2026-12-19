import { OwnerCreditPanel } from "@/components/owner/owner-credit-panel";
import { OwnerLiveSearch } from "@/components/owner/owner-live-search";
import { ExportLink } from "@/components/owner/ui";
import { getCreditPaymentMethods } from "@/lib/credit-payment-methods";
import { formatPrice } from "@/lib/owner-format";
import { getOwnerCredit } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

export default async function OwnerCreditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const [data, paymentMethods] = await Promise.all([
    getOwnerCredit({ q }),
    getCreditPaymentMethods(),
  ]);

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
          <p className="mt-1.5 max-w-2xl text-[0.84rem] text-muted">
            Companies, schools and regular customers who take goods now and pay later. Credit
            invoices reduce stock immediately; pay specific products, remove ended accounts (history
            stays saved), or restore them below. Type in the search to filter live and see close
            matches.
          </p>
        </div>
        <ExportLink href="/api/owner/export?type=credit" />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-2 text-center sm:grid-cols-3 sm:gap-3">
        <div className="rounded-2xl border border-line bg-white/70 px-3 py-3">
          <p className="text-[0.6rem] font-semibold tracking-[0.12em] text-muted uppercase">
            Outstanding
          </p>
          <p className="mt-1 font-display text-xl text-clay sm:text-2xl">
            {formatPrice(data.totals.outstanding)}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white/70 px-3 py-3">
          <p className="text-[0.6rem] font-semibold tracking-[0.12em] text-muted uppercase">
            Credit given
          </p>
          <p className="mt-1 font-display text-xl text-forest sm:text-2xl">
            {formatPrice(data.totals.invoiced)}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white/70 px-3 py-3">
          <p className="text-[0.6rem] font-semibold tracking-[0.12em] text-muted uppercase">
            Received
          </p>
          <p className="mt-1 font-display text-xl text-pine sm:text-2xl">
            {formatPrice(data.totals.paid)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <OwnerLiveSearch
          basePath="/owner/credit"
          initialQuery={q}
          placeholder="Search by company, contact, phone or invoice number…"
          suggestions={data.suggestions}
        />
      </div>

      <div className="mt-5">
        <OwnerCreditPanel
          accounts={data.accounts}
          totals={data.totals}
          paymentMethods={paymentMethods.map((method) => method.name)}
          standalone
          emptyText={
            q
              ? `No credit accounts match “${q}”.`
              : "No active credit accounts yet. Create a company or school in the desktop app's Credit page and its invoices appear here."
          }
        />
      </div>
    </div>
  );
}
