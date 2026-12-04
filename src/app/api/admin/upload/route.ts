import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getSessionUserId } from "@/lib/auth";

export const runtime = "nodejs";

const MAX_BYTES = 12 * 1024 * 1024;

/**
 * Uses Vercel Blob when BLOB_READ_WRITE_TOKEN is set (required on Vercel),
 * otherwise writes to public/uploads for local development.
 */
export async function POST(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "No files received" }, { status: 400 });
  }

  const useBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const localDir = path.join(process.cwd(), "public", "uploads");
  if (!useBlob) await mkdir(localDir, { recursive: true });

  const urls: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    if (!file.type.startsWith("image/")) {
      errors.push(`${file.name}: not an image`);
      continue;
    }
    if (file.size > MAX_BYTES) {
      errors.push(`${file.name}: over 12 MB`);
      continue;
    }

    try {
      const buffer = Buffer.from(await file.arrayBuffer());
      const processed = await sharp(buffer)
        .rotate()
        .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer();

      const name = `${randomUUID()}.webp`;

      if (useBlob) {
        const blob = await put(`products/${name}`, processed, {
          access: "public",
          contentType: "image/webp",
          addRandomSuffix: false,
        });
        urls.push(blob.url);
      } else {
        await writeFile(path.join(localDir, name), processed);
        urls.push(`/uploads/${name}`);
      }
    } catch (error) {
      errors.push(
        `${file.name}: ${error instanceof Error ? error.message : "could not be processed"}`,
      );
    }
  }

  if (urls.length === 0) {
    return NextResponse.json(
      { error: errors.join("; ") || "Upload failed" },
      { status: 400 },
    );
  }

  return NextResponse.json({ urls, errors, storage: useBlob ? "blob" : "local" });
}
