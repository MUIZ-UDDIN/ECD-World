import { NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { syncAuthorised, syncStaff } from "@/lib/sync-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 12 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);
const NO_STORE = { "Cache-Control": "no-store" };

/** Desktop app uploads a product photo here; stored in Postgres, served by /api/images/[id]. */
export async function POST(request: Request) {
  if (!syncAuthorised(request)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401, headers: NO_STORE });
  }
  const staff = await syncStaff(request);
  if (!staff) {
    return NextResponse.json(
      { error: "Staff sign-in required." },
      { status: 401, headers: NO_STORE },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file received" }, { status: 400, headers: NO_STORE });
  }
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    return NextResponse.json(
      { error: "Only JPEG, PNG, WebP, AVIF or GIF images are allowed" },
      { status: 415, headers: NO_STORE },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Image is over 12 MB" },
      { status: 413, headers: NO_STORE },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    // Re-encode to WebP (drops metadata; pixel cap guards decompression bombs).
    const processed = await sharp(buffer, { limitInputPixels: 25_000_000 })
      .rotate()
      .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer();

    const image = await prisma.uploadedImage.create({
      data: { data: Uint8Array.from(processed), mime: "image/webp" },
    });
    return NextResponse.json(
      { url: `/api/images/${image.id}` },
      { status: 201, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Could not process the image." },
      { status: 400, headers: NO_STORE },
    );
  }
}
