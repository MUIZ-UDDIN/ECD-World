import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { ShopBrowser } from "@/components/shop-browser";
import { getCategories, getCategoryBySlug, getProductsInCategory } from "@/lib/catalog-db";
import { categoryCopy } from "@/lib/site";

type Params = { category: string };

export async function generateStaticParams(): Promise<Params[]> {
  const categories = await getCategories();
  return categories.map((category) => ({ category: category.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Collection not found" };
  const copy = categoryCopy[slug];
  const title = copy?.title ?? category.name;

  return {
    title,
    description: `${copy?.blurb ?? category.blurb} — ${category.count} handcrafted pieces from the ECD World workshop. Prices in PKR, shipped across Pakistan.`,
    alternates: { canonical: `/shop/${slug}` },
  };
}

export default async function CategoryPage({ params }: { params: Promise<Params> }) {
  const { category: slug } = await params;
  const [category, items, categories] = await Promise.all([
    getCategoryBySlug(slug),
    getProductsInCategory(slug),
    getCategories(),
  ]);
  if (!category) notFound();

  const copy = categoryCopy[slug];

  return (
    <>
      <PageHeader
        eyebrow={`Collection ${copy?.index ?? ""}`}
        title={copy?.title ?? category.name}
        description={copy?.blurb ?? category.blurb}
      >
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Shop", href: "/shop" },
            { label: copy?.title ?? category.name },
          ]}
          className="mb-6"
        />
      </PageHeader>

      <div className="wrap pt-2 pb-20 md:pb-28">
        <ShopBrowser
          items={items}
          categories={categories}
          fixedCategory={slug}
        />
      </div>
    </>
  );
}
