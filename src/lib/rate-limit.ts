/**
 * Small in-memory rate limiter.
 * Per server instance — good enough to blunt form spam and password guessing.
 * A multi-region deployment would need Redis for a global limit.
 */
type Entry = { count: number; resetAt: number };

const buckets = new Map<string, Entry>();

function sweep(now: number) {
  if (buckets.size <= 5000) return;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
}

/** Check without consuming — used before a login attempt. */
export function checkRateLimit(key: string, limit: number) {
  const now = Date.now();
  sweep(now);
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) return { ok: true, retryAfter: 0 };
  if (entry.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfter: 0 };
}

/** Count a failed attempt. Successful logins never consume the budget. */
export function recordFailure(key: string, windowMs: number) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count += 1;
}

export function clearRateLimit(key: string) {
  buckets.delete(key);
}

export function clientIp(headers: Headers) {
  // Vercel's own edge header is not inherited from the client (unlike a raw
  // X-Forwarded-For sent to a self-hosted server). Fall back for local use.
  const vercel = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || "unknown";
}
