import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/db";
import type { Category, Product, Settings, StoreProduct } from "@/lib/catalog";

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  shortDescription: string;
  description: string;
  price: number | null;
  regularPrice: number | null;
  onSale: boolean;
  inStock: boolean;
  stock: number | null;
  featured: boolean;
  published: boolean;
  primaryCategory: string | null;
  images: { url: string }[];
  categories: { slug: string; name: string }[];
};

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sku: row.sku,
    shortDescription: row.shortDescription,
    description: row.description
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean),
    price: row.price,
    regularPrice: row.regularPrice,
    onSale: row.onSale,
    currency: "PKR",
    inStock: row.inStock,
    stock: row.stock,
    featured: row.featured,
    published: row.published,
    categories: row.categories,
    primaryCategory: row.primaryCategory ?? row.categories[0]?.slug ?? "ecd-materials",
    images: row.images.map((image) => image.url),
  };
}

const include = {
  images: { orderBy: { position: "asc" as const } },
  categories: { select: { slug: true, name: true } },
};

export const getProducts = cache(async (includeDrafts = false): Promise<Product[]> => {
  const rows = await prisma.product.findMany({
    where: includeDrafts ? undefined : { published: true },
    orderBy: { name: "asc" },
    include,
  });
  return rows.map((row) => mapProduct(row as ProductRow));
});

export const getProductBySlug = cache(async (slug: string): Promise<Product | null> => {
  const row = await prisma.product.findUnique({ where: { slug }, include });
  return row ? mapProduct(row as ProductRow) : null;
});

export const getProductsInCategory = cache(async (slug: string): Promise<Product[]> => {
  const rows = await prisma.product.findMany({
    where: { published: true, categories: { some: { slug } } },
    orderBy: { name: "asc" },
    include,
  });
  return rows.map((row) => mapProduct(row as ProductRow));
});

export const getCategories = cache(async (): Promise<Category[]> => {
  const rows = await prisma.category.findMany({
    orderBy: { position: "asc" },
    include: {
      _count: { select: { products: { where: { published: true } } } },
      products: {
        where: { published: true, images: { some: {} } },
        orderBy: { name: "asc" },
        take: 1,
        include: { images: { orderBy: { position: "asc" }, take: 1 } },
      },
    },
  });

  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    count: row._count.products,
    image: row.products[0]?.images[0]?.url ?? null,
    blurb: row.blurb,
  }));
});

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const categories = await getCategories();
  return categories.find((category) => category.slug === slug) ?? null;
}

export async function getPricedProducts(): Promise<Product[]> {
  const products = await getProducts();
  return products.filter((product) => product.price !== null);
}

export const getStoreProducts = cache(async (): Promise<StoreProduct[]> => {
  const rows = await prisma.product.findMany({
    where: { published: true },
    orderBy: { name: "asc" },
    select: {
      slug: true,
      name: true,
      price: true,
      primaryCategory: true,
      images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
      categories: { select: { slug: true, name: true }, take: 1 },
    },
  });

  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    price: row.price,
    image: row.images[0]?.url ?? null,
    categorySlug: row.primaryCategory ?? row.categories[0]?.slug ?? "ecd-materials",
    categoryName: row.categories[0]?.name ?? "ECD",
  }));
});

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await prisma.setting.findMany();
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
});

export async function getProductStats() {
  const [total, priced] = await Promise.all([
    prisma.product.count({ where: { published: true } }),
    prisma.product.count({ where: { published: true, price: { not: null } } }),
  ]);
  return { total, priced, priceOnRequest: total - priced };
}
