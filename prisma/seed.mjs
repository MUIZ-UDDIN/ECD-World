/**
 * Seeds the admin database from the catalogue snapshot and creates the first
 * admin user from ADMIN_EMAIL / ADMIN_PASSWORD.
 *
 * Run: node --env-file=.env prisma/seed.mjs
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { readFile } from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const root = path.resolve(import.meta.dirname, "..");

const CATEGORY_COPY = {
  blocks: { name: "Blocks", blurb: "Boxed building sets for open-ended play.", position: 1 },
  sensorial: { name: "Sensorial", blurb: "Refining the senses — size, colour, texture and form.", position: 2 },
  language: { name: "Language", blurb: "From sandpaper letters to grammar boxes.", position: 3 },
  toys: { name: "Toys", blurb: "Small sets for unhurried, early play.", position: 4 },
  "ecd-materials": { name: "ECD Materials", blurb: "The complete classroom, piece by piece.", position: 5 },
};

const SETTINGS = {
  whatsappNumber: "923425061404",
  email: "shams.hunzai49@gmail.com",
  phone: "+92 342 5061404",
  announcement: "Free delivery on orders over ₨ 15,000 · Shipped nationwide",
  freeDeliveryThreshold: "15000",
};

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set (see .env)");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.adminUser.upsert({
    where: { email },
    update: { passwordHash },
    create: { email, passwordHash, name: "Administrator" },
  });
  console.log(`admin: ${email}`);

  for (const [key, value] of Object.entries(SETTINGS)) {
    await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value } });
  }
  console.log(`settings: ${Object.keys(SETTINGS).length}`);

  const catalog = JSON.parse(await readFile(path.join(root, "src/data/catalog.json"), "utf8"));

  const categoryIds = new Map();
  for (const category of catalog.categories) {
    const copy = CATEGORY_COPY[category.slug] ?? { name: category.name, blurb: "", position: 99 };
    const record = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: copy.name, blurb: copy.blurb, position: copy.position },
      create: { slug: category.slug, name: copy.name, blurb: copy.blurb, position: copy.position },
    });
    categoryIds.set(category.slug, record.id);
  }
  console.log(`categories: ${categoryIds.size}`);

  let count = 0;
  for (const product of catalog.products) {
    const data = {
      name: product.name,
      sku: product.sku ?? null,
      shortDescription: product.shortDescription ?? "",
      description: (product.description ?? []).join("\n\n"),
      price: product.price ?? null,
      regularPrice: product.regularPrice ?? null,
      onSale: Boolean(product.onSale),
      inStock: product.inStock !== false,
      featured: false,
      published: true,
      primaryCategory: product.primaryCategory ?? null,
    };

    const images = (product.images ?? []).map((url, index) => ({
      url,
      alt: product.name,
      position: index,
    }));

    const connect = (product.categories ?? [])
      .map((category) => categoryIds.get(category.slug))
      .filter(Boolean)
      .map((id) => ({ id }));

    await prisma.product.upsert({
      where: { slug: product.slug },
      update: {
        ...data,
        images: { deleteMany: {}, create: images },
        categories: { set: connect },
      },
      create: {
        ...data,
        slug: product.slug,
        images: { create: images },
        categories: { connect },
      },
    });
    count += 1;
  }
  console.log(`products: ${count}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
