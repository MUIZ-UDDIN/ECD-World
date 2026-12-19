import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link2,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { Category, LocalProduct, ProductInput } from "../../../shared/types";
import { Button, Card, Checkbox, Field, Input, Modal, Spinner, Textarea } from "./ui";
import { LiveSearch, type LiveSearchSuggestion } from "./LiveSearch";
import { cn, imageUrl, slugify } from "../lib/format";

type FormState = {
  name: string;
  slug: string;
  sku: string;
  shortDescription: string;
  description: string;
  price: string;
  costPrice: string;
  regularPrice: string;
  trackStock: boolean;
  stock: string;
  inStock: boolean;
  onSale: boolean;
  featured: boolean;
  published: boolean;
  categories: string[];
  images: string[];
};

function initialForm(product: LocalProduct | null): FormState {
  if (!product) {
    return {
      name: "",
      slug: "",
      sku: "",
      shortDescription: "",
      description: "",
      price: "",
      costPrice: "",
      regularPrice: "",
      trackStock: true,
      stock: "0",
      inStock: true,
      onSale: false,
      featured: false,
      published: true,
      categories: [],
      images: [],
    };
  }
  return {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    shortDescription: product.shortDescription,
    description: product.description,
    price: product.price === null ? "" : String(product.price),
    costPrice: product.costPrice === null ? "" : String(product.costPrice),
    regularPrice: product.regularPrice === null ? "" : String(product.regularPrice),
    trackStock: product.stock !== null,
    stock: product.stock === null ? "0" : String(product.stock),
    inStock: product.inStock,
    onSale: product.onSale,
    featured: product.featured,
    published: product.published,
    categories: product.categories,
    images: product.images,
  };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

function toNumberOrNull(value: string) {
  const digits = value.replace(/[^\d]/g, "");
  return digits === "" ? null : Number.parseInt(digits, 10);
}

export function ProductModal({
  open,
  product,
  categories,
  serverUrl,
  showCost,
  onClose,
  onSaved,
  onCategoryCreated,
}: {
  open: boolean;
  product: LocalProduct | null;
  categories: Category[];
  serverUrl: string;
  /** The product manager does not see cost prices. */
  showCost: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  onCategoryCreated?: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => initialForm(product));
  const [cats, setCats] = useState<Category[]>(categories);
  const [categoryQuery, setCategoryQuery] = useState("");

  const categorySuggestions = useMemo<LiveSearchSuggestion[]>(
    () =>
      cats.map((category) => ({
        label: category.name,
        hint:
          category.count === undefined
            ? `Collection · ${category.slug}`
            : `Collection · ${category.count} ${category.count === 1 ? "product" : "products"}`,
        value: category.name,
      })),
    [cats],
  );
  const [newCategory, setNewCategory] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [skuTouched, setSkuTouched] = useState(Boolean(product?.sku));
  const skuSeq = useRef(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setForm(initialForm(product));
    setCats(categories);
    setCategoryQuery("");
    setNewCategory("");
    setCategoryError(null);
    setSlugTouched(Boolean(product));
    setSkuTouched(Boolean(product?.sku));
    setError(null);
    setImageUrlInput("");
  }, [open, product]);

  const patch = (partial: Partial<FormState>) => setForm((current) => ({ ...current, ...partial }));

  const requestAutoSku = (name: string) => {
    const seq = ++skuSeq.current;
    void window.ecd.products
      .suggestSku({ name, excludeSlug: product?.slug })
      .then((sku) => {
        if (skuSeq.current === seq) {
          setForm((current) => ({ ...current, sku }));
        }
      })
      .catch(() => undefined);
  };

  const handleName = (name: string) => {
    setForm((current) => ({
      ...current,
      name,
      slug: slugTouched ? current.slug : slugify(name),
    }));
    if (!skuTouched) requestAutoSku(name);
  };

  const handleSku = (value: string) => {
    skuSeq.current += 1;
    if (!value.trim()) {
      setSkuTouched(false);
      patch({ sku: value });
      if (form.name.trim()) requestAutoSku(form.name);
      return;
    }
    setSkuTouched(true);
    patch({ sku: value });
  };

  const createNewCategory = async () => {
    const name = newCategory.trim();
    if (!name) return;
    setCreatingCategory(true);
    setCategoryError(null);
    try {
      const result = await window.ecd.createCategory({ name });
      if (!result.ok || !result.data) {
        setCategoryError(result.error ?? "Could not add the collection.");
        return;
      }
      const created = result.data;
      setCats((current) =>
        [...current.filter((item) => item.slug !== created.slug), created].sort(
          (a, b) => a.position - b.position || a.name.localeCompare(b.name),
        ),
      );
      setForm((current) => ({
        ...current,
        categories: current.categories.includes(created.slug)
          ? current.categories
          : [...current.categories, created.slug],
      }));
      setNewCategory("");
      onCategoryCreated?.();
    } finally {
      setCreatingCategory(false);
    }
  };

  const toggleCategory = (slug: string) => {
    setForm((current) => ({
      ...current,
      categories: current.categories.includes(slug)
        ? current.categories.filter((item) => item !== slug)
        : [...current.categories, slug],
    }));
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setUploading(true);
    setError(null);
    try {
      for (let index = 0; index < list.length; index += 1) {
        const file = list[index];
        setUploadProgress({ current: index + 1, total: list.length });
        const base64 = await fileToBase64(file);
        const { url } = await window.ecd.uploadImage({ name: file.name, type: file.type, base64 });
        setForm((current) => ({ ...current, images: [...current.images, url] }));
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const moveImage = (index: number, target: number) => {
    setForm((current) => {
      if (target < 0 || target >= current.images.length) return current;
      const next = [...current.images];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...current, images: next };
    });
  };

  const save = async () => {
    if (!form.name.trim()) {
      setError("Give the product a name first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let sku = form.sku.trim();
      if (!sku) {
        sku = await window.ecd.products.suggestSku({
          name: form.name.trim(),
          excludeSlug: product?.slug,
        });
      }
      const payload: ProductInput = {
        originalSlug: product?.slug,
        slug: slugify(form.slug || form.name),
        name: form.name.trim(),
        sku,
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        price: toNumberOrNull(form.price),
        costPrice: showCost ? toNumberOrNull(form.costPrice) : null,
        regularPrice: toNumberOrNull(form.regularPrice),
        stock: form.trackStock ? (toNumberOrNull(form.stock) ?? 0) : null,
        onSale: form.onSale,
        inStock: form.inStock,
        featured: form.featured,
        published: form.published,
        primaryCategory: form.categories[0] ?? "",
        categories: form.categories,
        images: form.images,
      };
      await window.ecd.products.save(payload);
      onSaved(product ? "Product updated — syncing to the website." : "Product added — syncing to the website.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the product.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!product) return;
    if (!window.confirm(`Delete “${product.name}”? It will be removed from the website too.`)) return;
    setSaving(true);
    try {
      await window.ecd.products.remove(product.slug);
      onSaved("Product deleted — syncing to the website.");
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not delete the product.");
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={product ? "Edit product" : "Add product"}
      subtitle={product ? `/product/${product.slug}` : "New products appear on the website after the next sync."}
      footer={
        <>
          {product && (
            <Button variant="danger" onClick={remove} disabled={saving} className="mr-auto">
              <Trash2 className="size-3.5" /> Delete
            </Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || uploading}>
            {saving && <Spinner />}
            {product ? "Save changes" : "Add product"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-5 gap-5">
        <div className="col-span-3 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name" className="col-span-2">
              <Input value={form.name} onChange={(event) => handleName(event.target.value)} placeholder="Pink Tower" />
            </Field>
            <Field label="URL slug" hint={`/product/${form.slug || "…"}`}>
              <Input
                value={form.slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  patch({ slug: event.target.value });
                }}
              />
            </Field>
            <Field label="SKU" hint="Auto-generated from the name — edit it if you use your own codes.">
              <Input
                value={form.sku}
                onChange={(event) => handleSku(event.target.value)}
                placeholder="ECD-S-06"
              />
            </Field>
          </div>

          <Field label="Short description" hint="Shown under the product title on the website.">
            <Textarea
              rows={2}
              value={form.shortDescription}
              onChange={(event) => patch({ shortDescription: event.target.value })}
            />
          </Field>

          <Field label="Full description" hint="Leave a blank line between paragraphs.">
            <Textarea
              rows={6}
              value={form.description}
              onChange={(event) => patch({ description: event.target.value })}
            />
          </Field>

          <div className={cn("grid gap-4", showCost ? "grid-cols-3" : "grid-cols-2")}>
            <Field label="Price (PKR)" hint="Leave empty for “Price on request”.">
              <Input
                inputMode="numeric"
                value={form.price}
                onChange={(event) => patch({ price: event.target.value })}
                placeholder="Empty = on request"
              />
            </Field>
            {showCost && (
              <Field label="Cost price (PKR)" hint="Used to calculate profit.">
                <Input
                  inputMode="numeric"
                  value={form.costPrice}
                  onChange={(event) => patch({ costPrice: event.target.value })}
                  placeholder="What it costs you"
                />
              </Field>
            )}
            <Field label="Compare-at price">
              <Input
                inputMode="numeric"
                value={form.regularPrice}
                onChange={(event) => patch({ regularPrice: event.target.value })}
              />
            </Field>
          </div>

          <div className="rounded-2xl border border-line bg-white/60 p-4">
            <p className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">Inventory</p>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <Checkbox
                  label="Track stock count"
                  checked={form.trackStock}
                  onChange={(value) => patch({ trackStock: value })}
                  hint="Untracked = made to order, never runs out."
                />
                {form.trackStock && (
                  <div className="mt-3 flex items-center gap-2">
                    <Input
                      aria-label="Stock units"
                      inputMode="numeric"
                      value={form.stock}
                      onChange={(event) => patch({ stock: event.target.value })}
                      className="w-24"
                    />
                    <span className="text-[0.76rem] text-muted">units on hand</span>
                  </div>
                )}
              </div>
              <div className="space-y-2.5">
                <Checkbox label="In stock (visible as available to buy)" checked={form.inStock} onChange={(value) => patch({ inStock: value })} />
                <Checkbox label="Published on the website" checked={form.published} onChange={(value) => patch({ published: value })} />
                <Checkbox label="Featured on home page" checked={form.featured} onChange={(value) => patch({ featured: value })} />
                <Checkbox label="Show sale badge" checked={form.onSale} onChange={(value) => patch({ onSale: value })} />
              </div>
            </div>
            {form.trackStock && (toNumberOrNull(form.stock) ?? 0) === 0 && form.inStock && (
              <p className="mt-3 text-[0.72rem] text-clay">
                Stock is 0 but “In stock” is ticked — the website will show it as available. Untick it or add stock.
              </p>
            )}
          </div>
        </div>

        <div className="col-span-2 space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">
                Collections
              </p>
              <span className="text-[0.66rem] text-muted">
                {form.categories.length} selected
              </span>
            </div>
            <LiveSearch
              className="mt-3"
              value={categoryQuery}
              onChange={setCategoryQuery}
              suggestions={categorySuggestions}
              placeholder="Search collections…"
              inputClassName="py-1.5 pr-8 pl-8 text-[0.76rem]"
            />
            <div className="mt-2.5 max-h-44 space-y-2 overflow-y-auto pr-1">
              {cats.filter((category) =>
                category.name.toLowerCase().includes(categoryQuery.trim().toLowerCase()),
              ).length === 0 ? (
                <p className="py-3 text-center text-[0.72rem] text-muted">
                  {categoryQuery.trim() ? "No collections match that search." : "No collections yet."}
                </p>
              ) : (
                cats
                  .filter((category) =>
                    category.name.toLowerCase().includes(categoryQuery.trim().toLowerCase()),
                  )
                  .map((category) => (
                    <Checkbox
                      key={category.slug}
                      label={`${category.name}${category.count !== undefined ? ` (${category.count})` : ""}`}
                      checked={form.categories.includes(category.slug)}
                      onChange={() => toggleCategory(category.slug)}
                    />
                  ))
              )}
            </div>
            <div className="mt-3 border-t border-line pt-3">
              <div className="flex gap-1.5">
                <Input
                  value={newCategory}
                  onChange={(event) => {
                    setNewCategory(event.target.value);
                    setCategoryError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void createNewCategory();
                    }
                  }}
                  maxLength={60}
                  placeholder="Add your own collection…"
                  className="py-1.5 text-[0.76rem]"
                />
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => void createNewCategory()}
                  disabled={creatingCategory || !newCategory.trim()}
                >
                  {creatingCategory ? <Spinner /> : <Plus className="size-3.5" />}
                  Add
                </Button>
              </div>
              {categoryError && (
                <p className="mt-1.5 text-[0.7rem] text-clay">{categoryError}</p>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-[0.7rem] font-semibold tracking-[0.14em] text-muted uppercase">Images</p>
              <span className="text-[0.68rem] text-muted">{form.images.length}</span>
            </div>

            {form.images.length > 0 && (
              <ul className="mt-3 space-y-2">
                {form.images.map((url, index) => (
                  <li key={`${url}-${index}`} className="flex items-center gap-2 rounded-xl border border-line bg-white/70 p-2">
                    <div className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-white">
                      <img
                        src={imageUrl(serverUrl, url)}
                        alt=""
                        className="size-full object-contain p-0.5"
                      />
                      {index === 0 && (
                        <span className="absolute inset-x-0 bottom-0 bg-forest/85 py-0.5 text-center text-[0.5rem] font-semibold tracking-wide text-cream uppercase">
                          Cover
                        </span>
                      )}
                    </div>
                    <p className="min-w-0 flex-1 truncate text-[0.68rem] text-muted">{url}</p>
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => moveImage(index, index - 1)}
                        disabled={index === 0}
                        className="rounded p-1 text-muted hover:bg-shell hover:text-forest disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveImage(index, index + 1)}
                        disabled={index === form.images.length - 1}
                        className="rounded p-1 text-muted hover:bg-shell hover:text-forest disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                      {index !== 0 && (
                        <button
                          type="button"
                          onClick={() => moveImage(index, 0)}
                          className="rounded p-1 text-muted hover:bg-shell hover:text-forest"
                          title="Make cover"
                        >
                          <Star className="size-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          patch({ images: form.images.filter((_, position) => position !== index) })
                        }
                        className="rounded p-1 text-muted hover:bg-blush/50 hover:text-clay"
                        title="Remove"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              multiple
              className="hidden"
              onChange={(event) => void uploadFiles(event.target.files)}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? <Spinner /> : <Upload className="size-3.5" />}
              {uploadProgress
                ? `Uploading ${uploadProgress.current} of ${uploadProgress.total}…`
                : uploading
                  ? "Uploading…"
                  : "Upload photos from this PC"}
            </Button>

            <div className="mt-2.5 flex gap-2">
              <Input
                value={imageUrlInput}
                onChange={(event) => setImageUrlInput(event.target.value)}
                placeholder="…or paste an image URL"
                className="py-2 text-[0.76rem]"
              />
              <Button
                variant="soft"
                size="sm"
                onClick={() => {
                  const url = imageUrlInput.trim();
                  if (!url) return;
                  patch({ images: [...form.images, url] });
                  setImageUrlInput("");
                }}
              >
                <Link2 className="size-3.5" />
              </Button>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[0.66rem] leading-relaxed text-muted">
              <ImagePlus className="mt-0.5 size-3 shrink-0" />
              Select one or more photos at once. First is the cover; extra photos show as a gallery
              on the website. Resized to WebP on upload.
            </p>
          </Card>

          {error && (
            <p role="alert" className="rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
              {error}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
