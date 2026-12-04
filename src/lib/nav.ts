import type { Category } from "@/lib/catalog";
import { categoryCopy } from "@/lib/site";

export type NavLink = { href: string; label: string };

export function buildNavLinks(categories: Category[]): NavLink[] {
  return [
    { href: "/shop", label: "Shop all" },
    ...categories
      .filter((category) => category.slug !== "ecd-materials")
      .map((category) => ({
        href: `/shop/${category.slug}`,
        label: categoryCopy[category.slug]?.title ?? category.name,
      })),
  ];
}

export function buildShopMenu(categories: Category[]) {
  return categories.map((category) => ({
    href: `/shop/${category.slug}`,
    label: categoryCopy[category.slug]?.title ?? category.name,
    blurb: categoryCopy[category.slug]?.blurb ?? category.blurb,
    count: category.count,
    image: category.image,
  }));
}
