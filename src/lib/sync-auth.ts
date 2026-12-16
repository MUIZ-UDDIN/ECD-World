import "server-only";

export function syncAuthorised(request: Request) {
  const key = process.env.SYNC_KEY;
  if (!key) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token.length > 0 && token === key;
}
