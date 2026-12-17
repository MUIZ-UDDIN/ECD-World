import { OwnerBell } from "@/components/owner/owner-bell";
import { getOwnerRecentActivity, getUnseenActivityCount } from "@/lib/owner-stats";

/**
 * Loaded inside <Suspense> in the owner layout so the bell data never blocks
 * the dashboard page from streaming.
 */
export async function OwnerBellServer() {
  const [unseen, recentActivity] = await Promise.all([
    getUnseenActivityCount(),
    getOwnerRecentActivity(5),
  ]);
  return <OwnerBell initialUnseen={unseen} activities={recentActivity} />;
}
