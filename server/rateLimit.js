/**
 * Nevrossa Health AI — In-memory fixed-window rate limiter
 *
 * No external dependency: the app has no shared store, so per-process counters
 * are the appropriate scope for this demo server.
 */

export function createRateLimiter({
  windowMs = 60_000,
  max = 60,
  keyPrefix = 'default',
  message = 'Too many requests. Please slow down and try again shortly.',
} = {}) {
  const buckets = new Map();

  // Drop expired buckets so the map cannot grow without bound.
  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }, Math.max(windowMs, 30_000));
  if (typeof sweeper.unref === 'function') sweeper.unref();

  return function rateLimit(req, res, next) {
    // Authenticated requests are limited per account; everything else per IP.
    const identity = req.session?.sub || req.ip || 'unknown';
    const key = `${keyPrefix}:${identity}`;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    bucket.count += 1;

    if (bucket.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({ error: message });
    }

    return next();
  };
}
