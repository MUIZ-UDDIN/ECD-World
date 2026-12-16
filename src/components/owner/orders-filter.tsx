"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { STATUS_LABELS } from "@/lib/owner-format";

const STATUSES = ["all", "new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export function OrdersFilter({ active, q }: { active: string; q: string }) {
  const router = useRouter();

  return (
    <label className="relative block">
      <span className="sr-only">Filter orders by status</span>
      <select
        value={active}
        onChange={(event) => {
          const params = new URLSearchParams();
          if (event.target.value !== "all") params.set("status", event.target.value);
          if (q) params.set("q", q);
          const query = params.toString();
          router.push(`/owner/orders${query ? `?${query}` : ""}`);
        }}
        className="w-full appearance-none rounded-full border border-line bg-white/80 py-2.5 pr-10 pl-4 text-[0.84rem] font-medium text-forest focus:border-forest focus:outline-none"
      >
        {STATUSES.map((status) => (
          <option key={status} value={status}>
            {status === "all" ? "All statuses" : STATUS_LABELS[status]}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
    </label>
  );
}
