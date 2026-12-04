import type { StoreProduct } from "@/lib/catalog";
import type { CartLine } from "@/store/use-store";

export type ResolvedLine = CartLine & { product: StoreProduct };

export function productIndex(products: StoreProduct[]) {
  return new Map(products.map((product) => [product.slug, product]));
}

export function resolveLines(lines: CartLine[], products: StoreProduct[]): ResolvedLine[] {
  const index = productIndex(products);
  return lines.flatMap((line) => {
    const product = index.get(line.slug);
    return product ? [{ ...line, product }] : [];
  });
}

export type CartSummary = {
  lines: ResolvedLine[];
  itemCount: number;
  pricedSubtotal: number;
  quoteCount: number;
  pricedCount: number;
};

export function summariseCart(lines: CartLine[], products: StoreProduct[]): CartSummary {
  const resolved = resolveLines(lines, products);
  const priced = resolved.filter((line) => line.product.price !== null);
  return {
    lines: resolved,
    itemCount: resolved.reduce((sum, line) => sum + line.quantity, 0),
    pricedSubtotal: priced.reduce(
      (sum, line) => sum + (line.product.price as number) * line.quantity,
      0,
    ),
    quoteCount: resolved.filter((line) => line.product.price === null).length,
    pricedCount: priced.length,
  };
}

export function lineTotal(line: ResolvedLine): number | null {
  return line.product.price === null ? null : line.product.price * line.quantity;
}
