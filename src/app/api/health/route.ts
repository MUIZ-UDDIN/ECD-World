import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Sanitised connectivity check — never returns credentials. */
export async function GET() {
  const started = Date.now();
  try {
    const [products, orders, categories] = await Promise.all([
      prisma.product.count(),
      prisma.order.count(),
      prisma.category.count(),
    ]);
    return NextResponse.json({
      ok: true,
      database: "connected",
      latencyMs: Date.now() - started,
      counts: { products, orders, categories },
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    const message = raw
      .replace(/postgres(ql)?:\/\/[^\s]+/g, "[redacted]")
      .slice(0, 400);
    return NextResponse.json(
      {
        ok: false,
        database: "unreachable",
        latencyMs: Date.now() - started,
        error: message,
        hint: "Check DATABASE_URL in Vercel and Neon's compute status.",
      },
      { status: 503 },
    );
  }
}
