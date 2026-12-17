import { prisma } from "@/lib/db";

const SAFE_MIME = new Set(["image/webp", "image/jpeg", "image/png", "image/avif", "image/gif"]);

/** Serves product photos uploaded from the desktop app. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{1,64}$/i.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  const image = await prisma.uploadedImage.findUnique({
    where: { id },
    select: { data: true, mime: true },
  });

  if (!image) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": SAFE_MIME.has(image.mime) ? image.mime : "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
