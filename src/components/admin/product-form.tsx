"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Star, Trash2, X } from "lucide-react";
import { saveProductAction, deleteProductAction, type ActionState } from "@/lib/admin-actions";
import { cn } from "@/lib/utils";

export type ProductFormValues = {
  id?: string;
  name: string;
  slug: string;
  sku: string;
  shortDescription: string;
  description: string;
  price: number | null;
  regularPrice: number | null;
  onSale: boolean;
  inStock: boolean;
  featured: boolean;
  published: boolean;
  images: string[];
  categoryIds: string[];
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
}

export function ProductForm({
  product,
  categories,
}: {
  product?: ProductFormValues;
  categories: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    saveProductAction,
    null,
  );

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(product?.slug));
  const [priceOnRequest, setPriceOnRequest] = useState(product ? product.price === null : false);
  const [images, setImages] = useState<string[]>(product?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleName = (value: string) => {
    setName(value);
    if (!slugTouched) setSlug(slugify(value));
  };

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadError(null);
    try {
      const body = new FormData();
      Array.from(files).forEach((file) => body.append("files", file));
      const response = await fetch("/api/admin/upload", { method: "POST", body });
      const data = (await response.json()) as { urls?: string[]; error?: string };
      if (!response.ok || !data.urls) throw new Error(data.error ?? "Upload failed");
      setImages((current) => [...current, ...data.urls!]);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const move = (index: number, direction: number) => {
    setImages((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  return (
    <form action={formAction} className="grid gap-4 lg:grid-cols-3">
      {product?.id && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="images" value={JSON.stringify(images)} />

      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-2xl border border-line bg-white/70 p-5">
          <div className="grid gap-4">
            <div>
              <label htmlFor="name" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
                Name
              </label>
              <input
                id="name"
                name="name"
                required
                value={name}
                onChange={(event) => handleName(event.target.value)}
                className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="slug" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
                  URL slug
                </label>
                <input
                  id="slug"
                  name="slug"
                  value={slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(event.target.value);
                  }}
                  className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] text-muted focus:border-forest focus:outline-none"
                />
                <p className="mt-1 text-[0.68rem] text-muted">/product/{slug || "…"}</p>
              </div>
              <div>
                <label htmlFor="sku" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
                  SKU <span className="font-normal text-muted">(optional)</span>
                </label>
                <input
                  id="sku"
                  name="sku"
                  defaultValue={product?.sku ?? ""}
                  className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="shortDescription"
                className="mb-1.5 block text-[0.72rem] font-medium text-forest"
              >
                Short description
              </label>
              <textarea
                id="shortDescription"
                name="shortDescription"
                rows={3}
                defaultValue={product?.shortDescription ?? ""}
                className="w-full resize-none rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
              />
              <p className="mt-1 text-[0.68rem] text-muted">Shown under the product title.</p>
            </div>

            <div>
              <label
                htmlFor="description"
                className="mb-1.5 block text-[0.72rem] font-medium text-forest"
              >
                Full description
              </label>
              <textarea
                id="description"
                name="description"
                rows={9}
                defaultValue={product?.description ?? ""}
                className="w-full resize-y rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] leading-relaxed focus:border-forest focus:outline-none"
              />
              <p className="mt-1 text-[0.68rem] text-muted">
                Leave a blank line between paragraphs.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white/70 p-5">
          <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Pricing
          </h2>

          <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-cream/60 px-3.5 py-3">
            <input
              type="checkbox"
              name="priceOnRequest"
              checked={priceOnRequest}
              onChange={(event) => setPriceOnRequest(event.target.checked)}
              className="mt-0.5 size-4 accent-forest"
            />
            <span>
              <span className="block text-[0.82rem] font-medium text-forest">
                Price on request
              </span>
              <span className="block text-[0.7rem] text-muted">
                Made-to-order items are quoted by the workshop. Hides the price and shows
                “Price on request”.
              </span>
            </span>
          </label>

          <div className={cn("mt-4 grid gap-4 sm:grid-cols-2", priceOnRequest && "opacity-40")}>
            <div>
              <label htmlFor="price" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
                Price (PKR)
              </label>
              <input
                id="price"
                name="price"
                inputMode="numeric"
                disabled={priceOnRequest}
                defaultValue={product?.price ?? ""}
                className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="regularPrice"
                className="mb-1.5 block text-[0.72rem] font-medium text-forest"
              >
                Compare-at price
              </label>
              <input
                id="regularPrice"
                name="regularPrice"
                inputMode="numeric"
                disabled={priceOnRequest}
                defaultValue={product?.regularPrice ?? ""}
                className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
              />
            </div>
          </div>

          <label className="mt-3 flex cursor-pointer items-center gap-2 text-[0.8rem] text-forest">
            <input
              type="checkbox"
              name="onSale"
              defaultChecked={product?.onSale ?? false}
              className="size-4 accent-forest"
            />
            Show a sale badge
          </label>
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-white/70 p-5">
          <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Visibility
          </h2>
          <div className="mt-3 space-y-2.5">
            {[
              { name: "published", label: "Published", defaultChecked: product?.published ?? true },
              { name: "featured", label: "Featured on home", defaultChecked: product?.featured ?? false },
              { name: "inStock", label: "In stock", defaultChecked: product?.inStock ?? true },
            ].map((field) => (
              <label
                key={field.name}
                className="flex cursor-pointer items-center gap-2 text-[0.82rem] text-forest"
              >
                <input
                  type="checkbox"
                  name={field.name}
                  defaultChecked={field.defaultChecked}
                  className="size-4 accent-forest"
                />
                {field.label}
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white/70 p-5">
          <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Collections
          </h2>
          <div className="mt-3 space-y-2">
            {categories.map((category) => (
              <label
                key={category.id}
                className="flex cursor-pointer items-center gap-2 text-[0.82rem] text-forest"
              >
                <input
                  type="checkbox"
                  name="categories"
                  value={category.id}
                  defaultChecked={product?.categoryIds.includes(category.id) ?? false}
                  className="size-4 accent-forest"
                />
                {category.name}
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white/70 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Images
            </h2>
            <span className="text-[0.68rem] text-muted">{images.length}</span>
          </div>

          {images.length > 0 && (
            <ul className="mt-3 space-y-2">
              {images.map((url, index) => (
                <li
                  key={url}
                  className="flex items-center gap-2 rounded-xl border border-line bg-cream/50 p-1.5"
                >
                  <div className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-white">
                    <Image src={url} alt="" fill sizes="40px" className="object-contain p-0.5" />
                    {index === 0 && (
                      <span className="absolute inset-x-0 bottom-0 bg-forest/85 py-0.5 text-center text-[0.5rem] font-semibold tracking-wide text-cream uppercase">
                        Cover
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 justify-end gap-0.5">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      aria-label="Move up"
                      className="rounded p-1 text-muted hover:bg-shell hover:text-forest disabled:opacity-30"
                    >
                      <ChevronLeft className="size-3.5 -rotate-90" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === images.length - 1}
                      aria-label="Move down"
                      className="rounded p-1 text-muted hover:bg-shell hover:text-forest disabled:opacity-30"
                    >
                      <ChevronRight className="size-3.5 -rotate-90" aria-hidden />
                    </button>
                    {index !== 0 && (
                      <button
                        type="button"
                        onClick={() => move(index, -index)}
                        aria-label="Make cover"
                        className="rounded p-1 text-muted hover:bg-shell hover:text-forest"
                      >
                        <Star className="size-3.5" aria-hidden />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setImages((current) => current.filter((_, i) => i !== index))}
                      aria-label="Remove image"
                      className="rounded p-1 text-muted hover:bg-blush/50 hover:text-clay"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-cream/50 px-3 py-4 text-[0.78rem] text-muted transition-colors hover:border-forest/30 hover:text-forest">
            {uploading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ImagePlus className="size-4" aria-hidden />
            )}
            {uploading ? "Uploading…" : "Add images"}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(event) => upload(event.target.files)}
            />
          </label>
          {uploadError && <p className="mt-2 text-[0.7rem] text-clay">{uploadError}</p>}
          <p className="mt-2 text-[0.66rem] leading-relaxed text-muted">
            Resized to WebP automatically. First image is the cover.
          </p>
        </div>

        {product?.id && (
          <div className="rounded-2xl border border-clay/20 bg-blush/20 p-5">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-clay uppercase">
              Danger zone
            </h2>
            <p className="mt-1.5 text-[0.72rem] text-muted">
              Deleting removes the product from the storefront immediately.
            </p>
            <button
              type="submit"
              formAction={deleteProductAction}
              formNoValidate
              onClick={(event) => {
                if (!window.confirm("Delete this product? This cannot be undone.")) {
                  event.preventDefault();
                }
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-clay/30 px-4 py-2 text-[0.76rem] font-medium text-clay hover:bg-clay/10"
            >
              <Trash2 className="size-3.5" aria-hidden />
              Delete product
            </button>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5 lg:col-span-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[0.82rem] font-medium text-forest">
              {product?.id ? "Save your changes" : "Create the product"}
            </p>
            <p className="text-[0.72rem] text-muted">
              Everything above is included — pricing, collections and images.
            </p>
            {state?.error && (
              <p
                role="alert"
                className="mt-2 rounded-lg bg-blush/50 px-3 py-2 text-[0.74rem] text-clay"
              >
                {state.error}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/products"
              className="rounded-full border border-line px-4 py-2.5 text-[0.8rem] text-forest transition-colors hover:bg-shell"
            >
              Cancel
            </Link>
            {product?.slug && (
              <Link
                href={`/product/${product.slug}`}
                target="_blank"
                className="rounded-full border border-line px-4 py-2.5 text-[0.8rem] text-forest transition-colors hover:bg-shell"
              >
                View
              </Link>
            )}
            <button
              type="submit"
              disabled={pending || uploading}
              className="flex items-center gap-2 rounded-full bg-forest px-6 py-2.5 text-[0.82rem] font-medium text-cream transition-colors hover:bg-pine disabled:opacity-60"
            >
              {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              {product?.id ? "Save changes" : "Create product"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
