import { Search } from "lucide-react";
import { OwnerCreditPanel } from "@/components/owner/owner-credit-panel";
import { ExportLink } from "@/components/owner/ui";
import { getOwnerCredit } from "@/lib/owner-stats";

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
          <p className="mt-1.5 max-w-2xl text-[0.84rem] text-muted">
            Companies, schools and regular customers who take goods now and pay later. Credit
            invoices reduce stock immediately; pay specific products, remove ended accounts (history
            stays saved), or restore them below.
          </p>
        </div>
        <ExportLink href="/api/owner/export?type=credit" />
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
        {q && (
          <a
            href="/owner/credit"
            className="inline-flex items-center rounded-full border border-line bg-white/70 px-4 text-[0.8rem] font-medium text-muted hover:border-forest/30 hover:text-forest"
          >
            Clear
          </a>
        )}
      </form>

      <div className="mt-5">
        <OwnerCreditPanel
          accounts={data.accounts}
          totals={data.totals}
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
