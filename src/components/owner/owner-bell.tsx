"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { ownerMarkActivitySeenAction } from "@/lib/owner-actions";

export function OwnerBell({ initialUnseen }: { initialUnseen: number }) {
  const pathname = usePathname();
  const [unseen, setUnseen] = useState(initialUnseen);

  useEffect(() => {
    if (pathname.startsWith("/owner/activity") && unseen > 0) {
      setUnseen(0);
      void ownerMarkActivitySeenAction();
    }
  }, [pathname, unseen]);

  const label =
    unseen > 0
      ? `Activity notifications, ${unseen} unseen`
      : "Activity notifications";

  return (
    <Link
      href="/owner/activity"
      aria-label={label}
      title={label}
      className="relative inline-flex size-9 items-center justify-center rounded-full border border-line bg-white/70 text-muted transition-colors hover:border-forest/30 hover:text-forest"
    >
      <Bell className="size-4" aria-hidden />
      {unseen > 0 && (
        <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-clay px-1 text-[0.6rem] leading-none font-semibold text-cream ring-2 ring-cream">
          {unseen > 99 ? "99+" : unseen}
        </span>
      )}
    </Link>
  );
}
