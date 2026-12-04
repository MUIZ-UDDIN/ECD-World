import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProductForm } from "@/components/admin/product-form";
import { AdminPageHeader } from "@/components/admin/ui";
import { prisma } from "@/lib/db";

export default async function NewProductPage() {
  const categories = await prisma.category.findMany({ orderBy: { position: "asc" } });

  return (
    <>
      <Link
        href="/admin/products"
        className="mb-4 inline-flex items-center gap-1.5 text-[0.78rem] text-muted hover:text-forest"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Products
      </Link>

      <AdminPageHeader
        eyebrow="New"
        title="Add a product"
        description="It goes live as soon as you save, if published."
      />

      <ProductForm categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
    </>
  );
}
