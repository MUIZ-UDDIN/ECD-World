import Link from "next/link";
import { prisma } from "@/lib/db";
import { TeamAccountCreator } from "@/components/owner/team-account-creator";
import { OwnerAccountsManager } from "@/components/owner/owner-accounts-manager";
import { TeamManager } from "@/components/owner/team-manager";
import { currentOwner } from "@/lib/owner-auth";
import { formatDateTime, formatPrice, timeAgo } from "@/lib/owner-format";
import { getOwnerStaff } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

export default async function OwnerTeamPage() {
  const [owners, me, staff] = await Promise.all([
    prisma.ownerUser.findMany({
      orderBy: [{ active: "desc" }, { createdAt: "asc" }],
      select: { id: true, name: true, email: true, active: true, lastLoginAt: true },
    }),
    currentOwner(),
    getOwnerStaff(),
  ]);

  const ownerItems = owners.map((owner) => ({
    id: owner.id,
    name: owner.name,
    email: owner.email,
    active: owner.active,
    lastLogin: owner.lastLoginAt ? formatDateTime(owner.lastLoginAt) : "Never",
    isSelf: me?.id === owner.id,
  }));

  const items = staff.map((member) => ({
    id: member.id,
    name: member.name,
    username: member.username,
    active: member.active,
    online: member.online,
    lastLogin: member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "Never",
    lastSeen: member.lastSeenAt ? timeAgo(member.lastSeenAt) : "—",
    actions: member.actions,
    salesCount: member.salesCount,
    salesTotalLabel: formatPrice(member.salesTotal),
  }));

  return (
    <div>
      <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
        Access &amp; accounts
      </p>
      <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
        Team
      </h1>
      <p className="mt-1.5 max-w-2xl text-[0.84rem] text-muted">
        One Create account card with a toggle creates either type:{" "}
        <strong className="font-medium text-forest">Owner accounts</strong> open the website dashboard
        and the desktop Owner mode, while{" "}
        <strong className="font-medium text-forest">Product managers / workers</strong> sign in to the
        desktop Product manager app. Accounts are listed in two groups below. Pausing or removing an
        account only blocks its login — sales, orders, expenses, credit and activity history always
        stay on the dashboard.
      </p>

      <TeamAccountCreator />

      <section className="mt-8" aria-labelledby="owner-accounts-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="owner-accounts-heading" className="font-display text-2xl leading-tight text-forest">
            Owner accounts
          </h2>
          <span className="rounded-full border border-clay/25 bg-cream px-2.5 py-0.5 text-[0.62rem] font-semibold tracking-[0.12em] text-clay uppercase">
            Dashboard + Owner app
          </span>
        </div>
        <p className="mt-1 text-[0.78rem] text-muted">
          Edit name, email or password, pause an account, or remove it when no longer needed.
        </p>
        <OwnerAccountsManager initialOwners={ownerItems} hideCreate />
      </section>

      <section className="mt-10 border-t border-line pt-7" aria-labelledby="worker-accounts-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="worker-accounts-heading" className="font-display text-2xl leading-tight text-forest">
            Product managers / workers
          </h2>
          <span className="rounded-full border border-moss/30 bg-moss/10 px-2.5 py-0.5 text-[0.62rem] font-semibold tracking-[0.12em] text-pine uppercase">
            Desktop Product manager app
          </span>
        </div>
        <p className="mt-1 text-[0.78rem] text-muted">
          See who is online, edit accounts, and view each member&apos;s activity and shop sales.
        </p>

        <TeamManager initialStaff={items} hideCreate />
      </section>

      <p className="mt-6 flex flex-wrap items-center gap-1.5 text-[0.74rem] text-muted">
        Owner sees everything on the dashboard: every member&apos;s activity and sales stay saved
        even if their login is removed.
        <Link prefetch={false} href="/owner/activity" className="font-medium text-forest hover:text-clay">
          View all activity →
        </Link>
      </p>
    </div>
  );
}
