"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  createSession,
  destroySession,
  hashPassword,
  requireAdmin,
  verifyCredentials,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { clientIp, checkRateLimit, clearRateLimit, recordFailure } from "@/lib/rate-limit";

export type ActionState = { error?: string; success?: string } | null;

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

function parseIntOrNull(value: FormDataEntryValue | null) {
  if (value === null) return null;
  const raw = String(value).replace(/[^\d]/g, "");
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/* ------------------------------------------------------------------ auth --- */

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const ip = clientIp(await headers());
  const limitKey = `login:${ip}:${email.toLowerCase()}`;
  const check = checkRateLimit(limitKey, 6);
  if (!check.ok) {
    return {
      error: `Too many attempts. Try again in ${Math.ceil(check.retryAfter / 60)} minutes.`,
    };
  }

  const user = await verifyCredentials(email, password);
  if (!user) {
    recordFailure(limitKey, 15 * 60 * 1000);
    return { error: "Those details don't match an admin account." };
  }

  clearRateLimit(limitKey);
  await createSession(user.id);
  const next = String(formData.get("next") ?? "/admin");
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function logoutAction() {
  await destroySession();
  redirect("/admin/login");
}

/* -------------------------------------------------------------- products --- */

const productSchema = z.object({
  name: z.string().min(2, "Name is required."),
  slug: z.string().optional(),
  sku: z.string().optional(),
  shortDescription: z.string().optional(),
  description: z.string().optional(),
});

export async function saveProductAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "").trim() || null;
  const parsed = productSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    sku: String(formData.get("sku") ?? ""),
    shortDescription: String(formData.get("shortDescription") ?? ""),
    description: String(formData.get("description") ?? ""),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  }

  const name = parsed.data.name.trim();
  let slug = slugify(parsed.data.slug?.trim() || name);
  if (!slug) return { error: "Could not build a URL slug from that name." };

  const existing = await prisma.product.findUnique({ where: { slug } });
  if (existing && existing.id !== id) slug = `${slug}-${existing.id.slice(-4)}`;

  const priceOnRequest = formData.get("priceOnRequest") === "on";
  const price = priceOnRequest ? null : parseIntOrNull(formData.get("price"));
  const regularPrice = priceOnRequest ? null : parseIntOrNull(formData.get("regularPrice"));

  const imageUrls = JSON.parse(String(formData.get("images") ?? "[]")) as string[];
  const categoryIds = formData.getAll("categories").map(String).filter(Boolean);

  const categories = await prisma.category.findMany({
    where: { id: { in: categoryIds } },
    select: { id: true, slug: true },
  });

  const data = {
    name,
    slug,
    sku: parsed.data.sku?.trim() || null,
    shortDescription: parsed.data.shortDescription?.trim() ?? "",
    description: parsed.data.description?.trim() ?? "",
    price,
    regularPrice,
    onSale: formData.get("onSale") === "on",
    inStock: formData.get("inStock") === "on",
    featured: formData.get("featured") === "on",
    published: formData.get("published") === "on",
    primaryCategory: categories[0]?.slug ?? null,
  };

  const images = imageUrls.map((url, index) => ({ url, alt: name, position: index }));
  const connect = categories.map((category) => ({ id: category.id }));

  if (id) {
    await prisma.product.update({
      where: { id },
      data: {
        ...data,
        images: { deleteMany: {}, create: images },
        categories: { set: connect },
      },
    });
  } else {
    await prisma.product.create({
      data: { ...data, images: { create: images }, categories: { connect } },
    });
  }

  revalidatePath("/", "layout");
  redirect("/admin/products?saved=1");
}

export async function deleteProductAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) {
    await prisma.product.delete({ where: { id } }).catch(() => null);
    revalidatePath("/", "layout");
  }
  redirect("/admin/products?deleted=1");
}

/* ---------------------------------------------------------------- orders --- */

const ORDER_STATUSES = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export async function updateOrderStatusAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (id && ORDER_STATUSES.includes(status)) {
    await prisma.order.update({ where: { id }, data: { status } });
  }
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
}

/* -------------------------------------------------------------- settings --- */

export async function saveSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const keys = ["whatsappNumber", "email", "phone", "announcement", "freeDeliveryThreshold"];
  for (const key of keys) {
    const value = String(formData.get(key) ?? "").trim();
    await prisma.setting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }
  revalidatePath("/", "layout");
  return { success: "Settings saved." };
}

export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (next.length < 10) return { error: "Use at least 10 characters." };
  if (next !== confirm) return { error: "The new passwords don't match." };

  const valid = await verifyCredentials(admin.email, current);
  if (!valid) return { error: "Current password is incorrect." };

  await prisma.adminUser.update({
    where: { id: admin.id },
    data: { passwordHash: await hashPassword(next) },
  });
  return { success: "Password updated." };
}
