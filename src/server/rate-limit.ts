interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Sliding-window per-IP rate limiter for API routes.
 * In multi-instance production deployments, replace the Map store with Upstash Redis.
 */
export function checkRateLimit(
  identifier: string,
  maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS || 60),
  windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000)
): RateLimitResult {
  const now = Date.now();
  const current = buckets.get(identifier);

  if (!current || now >= current.resetAt) {
    const resetAt = now + windowMs;
    buckets.set(identifier, { count: 1, resetAt });
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), resetAt };
  }

  if (current.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: current.resetAt };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - current.count),
    resetAt: current.resetAt,
  };
}

export function getClientIdentifier(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "local-client";
}
