import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProductForm } from "@/components/admin/product-form";
import { AdminPageHeader } from "@/components/admin/ui";
import { prisma } from "@/lib/db";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [product, categories] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { position: "asc" } },
        categories: { select: { id: true } },
      },
    }),
    prisma.category.findMany({ orderBy: { position: "asc" } }),
  ]);

  if (!product) notFound();

  return (
    <>
      <Link
        href="/admin/products"
        className="mb-4 inline-flex items-center gap-1.5 text-[0.78rem] text-muted hover:text-forest"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Products
      </Link>

      <AdminPageHeader eyebrow="Editing" title={product.name} description={`/product/${product.slug}`} />

      <ProductForm
        product={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          sku: product.sku ?? "",
          shortDescription: product.shortDescription,
          description: product.description,
          price: product.price,
          regularPrice: product.regularPrice,
          onSale: product.onSale,
          inStock: product.inStock,
          featured: product.featured,
          published: product.published,
          images: product.images.map((image) => image.url),
          categoryIds: product.categories.map((category) => category.id),
        }}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      />
    </>
  );
}
