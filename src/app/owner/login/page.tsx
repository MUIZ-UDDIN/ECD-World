import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OwnerLoginForm } from "@/components/owner/owner-login-form";
import { isOwner } from "@/lib/owner-auth";

export const metadata: Metadata = {
  title: "Owner sign in",
  robots: { index: false, follow: false },
};

export default async function OwnerLoginPage() {
  if (await isOwner()) redirect("/owner");

  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="flex flex-col items-center gap-3">
          <Image
            src="/brand/logo-256.png"
            alt="ECD World"
            width={72}
            height={72}
            priority
            className="size-16 rounded-full object-cover ring-1 ring-line"
          />
          <span className="flex items-center gap-2.5">
            <span className="font-display text-2xl font-semibold tracking-[-0.03em] text-forest">
              ECD
            </span>
            <span className="h-4 w-px bg-taupe" aria-hidden />
            <span className="text-[0.58rem] font-semibold tracking-[0.34em] text-clay uppercase">
              World
            </span>
          </span>
        </Link>

        <div className="mt-8 rounded-3xl border border-line bg-white/60 p-7 shadow-lift">
          <h1 className="font-display text-2xl text-forest">Owner dashboard</h1>
          <p className="mt-1 text-[0.82rem] text-muted">
            Sales, profit, stock and worker activity — from anywhere.
          </p>
          <OwnerLoginForm />
        </div>

        <p className="mt-6 text-center text-[0.72rem] text-muted">
          <Link href="/" className="underline underline-offset-2 hover:text-forest">
            Back to the shop
          </Link>
        </p>
      </div>
    </div>
  );
}
