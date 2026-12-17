import Link from "next/link";
import { TeamManager } from "@/components/owner/team-manager";
import { formatDateTime, formatPrice, timeAgo } from "@/lib/owner-format";
import { getOwnerStaff } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

export default async function OwnerTeamPage() {
  const staff = await getOwnerStaff();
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
        Desktop access
      </p>
      <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
        Team
      </h1>
      <p className="mt-1.5 max-w-xl text-[0.84rem] text-muted">
        Create the username and password each product manager uses to sign in on the shop PC. See
        who is online, edit accounts, and view each member&apos;s activity and shop sales.
      </p>

      <TeamManager initialStaff={items} />

      <p className="mt-5 flex flex-wrap items-center gap-1.5 text-[0.74rem] text-muted">
        Owner sees everything on the dashboard: every member&apos;s activity and sales stay saved
        even if their login is deleted.
        <Link prefetch={false} href="/owner/activity" className="font-medium text-forest hover:text-clay">
          View all activity →
        </Link>
      </p>
    </div>
  );
}
