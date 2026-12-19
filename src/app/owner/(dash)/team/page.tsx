import Link from "next/link";
import { prisma } from "@/lib/db";
import { TeamAccountCreator } from "@/components/owner/team-account-creator";
import { TeamAccountsPanel } from "@/components/owner/team-accounts-panel";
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

  const workerItems = staff.map((member) => ({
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
        One Create account card with a toggle creates either a{" "}
        <strong className="font-medium text-forest">Product manager</strong> login or an{" "}
        <strong className="font-medium text-forest">Owner</strong> login. All accounts are listed
        together below — filter by Owners or Workers when needed. Pausing or removing an account
        only blocks its login; sales, orders, expenses, credit and activity history always stay on
        the dashboard.
      </p>

      <TeamAccountCreator />

      <section className="mt-7" aria-label="Accounts">
        <TeamAccountsPanel initialOwners={ownerItems} initialStaff={workerItems} />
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
