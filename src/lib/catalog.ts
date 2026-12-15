/**
 * Pure catalogue types and formatting helpers.
 * Data access lives in `catalog-db.ts` (server only).
 */

export type ProductCategory = {
  slug: string;
  name: string;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  shortDescription: string;
  description: string[];
  price: number | null;
  regularPrice: number | null;
  onSale: boolean;
  currency: string;
  inStock: boolean;
  stock: number | null;
  featured: boolean;
  published: boolean;
  categories: ProductCategory[];
  primaryCategory: string;
  images: string[];
};

export type Category = {
  slug: string;
  name: string;
  count: number;
  image: string | null;
  blurb: string;
};

/** A slim product shape safe to serialise to client components. */
export type StoreProduct = {
  slug: string;
  name: string;
  price: number | null;
  image: string | null;
  categorySlug: string;
  categoryName: string;
};

export type Settings = Record<string, string>;

export const FEATURED_ORDER = [
  "pink-tower",
  "long-red-rods",
  "cylinder-block-part-1",
  "roman-arch",
  "binomial-cube",
  "color-tablets",
  "geometric-solids-with-stand",
  "brown-stair-brown-lacquer",
  "metal-insets",
  "constructive-triangles-in-five-boxes",
];

export function featuredRank(slug: string): number {
  const index = FEATURED_ORDER.indexOf(slug);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

export function priceLabel(product: Pick<Product, "price">): string {
  return product.price === null ? "Price on request" : formatPrice(product.price);
}

export function formatPrice(value: number): string {
  return `₨ ${value.toLocaleString("en-PK")}`;
}

export function formatPriceCompact(value: number): string {
  if (value >= 1000) {
    const thousands = value / 1000;
    return `₨ ${thousands % 1 === 0 ? thousands : thousands.toFixed(1)}k`;
  }
  return `₨ ${value}`;
}

/** Related products prefer a shared, non-umbrella category. */
export function relatedProducts(all: Product[], product: Product, count = 4): Product[] {
  const shared = new Set(
    product.categories.map((c) => c.slug).filter((slug) => slug !== "ecd-materials"),
  );

  const scored = all
    .filter((candidate) => candidate.slug !== product.slug)
    .map((candidate) => ({
      product: candidate,
      score: candidate.categories.filter(
        (c) => shared.has(c.slug) && c.slug !== "ecd-materials",
      ).length,
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked = scored.slice(0, count).map((entry) => entry.product);
  if (picked.length < count) {
    for (const candidate of all) {
      if (picked.length >= count) break;
      if (candidate.slug === product.slug || picked.includes(candidate)) continue;
      picked.push(candidate);
    }
  }
  return picked;
}

export function featuredProducts(all: Product[], count = 8): Product[] {
  const bySlug = new Map(all.map((product) => [product.slug, product]));
  const picked: Product[] = [];
  for (const slug of FEATURED_ORDER) {
    const found = bySlug.get(slug);
    if (found && !picked.includes(found)) picked.push(found);
  }
  for (const product of all) {
    if (picked.length >= count) break;
    if (!picked.includes(product)) picked.push(product);
  }
  return picked.slice(0, count);
}
