import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { getSessionUserId } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Admin sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (await getSessionUserId()) redirect("/admin");
  const { next } = await searchParams;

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
          <h1 className="font-display text-2xl text-forest">Admin</h1>
          <p className="mt-1 text-[0.82rem] text-muted">Sign in to manage the catalogue.</p>
          <LoginForm next={next ?? "/admin"} />
        </div>

        <p className="mt-6 text-center text-[0.72rem] text-muted">
          Storefront?{" "}
          <Link href="/" className="underline underline-offset-2 hover:text-forest">
            Back to the site
          </Link>
        </p>
      </div>
    </div>
  );
}
