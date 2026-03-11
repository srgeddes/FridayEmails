import { NextRequest } from "next/server";

const windowMs = 60_000; // 1 minute
const maxRequests = 30;

const hits = new Map<string, { count: number; resetAt: number }>();

export function getClientIp(req: NextRequest): string {
  // On Vercel, req.ip is set by the edge. Fallback to x-forwarded-for (rightmost = closest proxy).
  if (req.ip) return req.ip;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim());
    return parts[parts.length - 1] || "unknown";
  }
  return "unknown";
}

export function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);

  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }

  entry.count++;
  if (entry.count > maxRequests) {
    return false;
  }
  return true;
}

// Clean up old entries periodically to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of hits) {
    if (now > entry.resetAt) {
      hits.delete(ip);
    }
  }
}, windowMs);
