import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getSessionUserId } from "@/lib/auth";

export const runtime = "nodejs";

const MAX_BYTES = 12 * 1024 * 1024;

/**
 * Local disk storage. On a serverless host this directory is ephemeral —
 * swap this for S3/R2/Vercel Blob before going live (see README).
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

  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });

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
      const name = `${randomUUID()}.webp`;
      await sharp(buffer)
        .rotate()
        .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 86 })
        .toFile(path.join(dir, name));
      urls.push(`/uploads/${name}`);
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

  return NextResponse.json({ urls, errors });
}
