// Simple in-memory fixed-window rate limiter. This app runs as a single Node
// process (server.js), so in-memory state is sufficient here - no Redis or
// other shared store needed, matching the rest of the codebase's bespoke,
// no-extra-infra style (e.g. frontend/src/services/cache.js).
//
// Used to slow down brute force / abuse against the endpoints that gate
// access to Approve Staff: guessing a password (auth/login, health-worker-
// auth/login), spamming applications (auth/register), or hammering
// approve/reject with a compromised or leaked admin token.
const buckets = new Map(); // key -> { count, resetAt }

// Pure and deterministic (takes `now` explicitly) so it's trivial to unit
// test without real timers, and so a test can reset specific keys instead of
// wiping every limiter's state.
function checkLimit(key, { windowMs, max }, now = Date.now()) {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { limited: false, remaining: max - 1, resetAt: now + windowMs };
  }
  bucket.count += 1;
  if (bucket.count > max) {
    return { limited: true, remaining: 0, resetAt: bucket.resetAt };
  }
  return { limited: false, remaining: max - bucket.count, resetAt: bucket.resetAt };
}

// Express middleware factory.
//   windowMs, max - the limit: at most `max` requests per `windowMs`.
//   keyFn(req)    - what to count against. Defaults to source IP; pass one
//                   that reads req.user (e.g. approve/reject, mounted after
//                   protect()) for a per-account limit instead - several
//                   admins can share an office IP, and IP-only would let one
//                   account's abuse lock out the others.
function rateLimit({ windowMs, max, keyFn = (req) => req.ip, message = 'Too many requests. Please try again later.' }) {
  return (req, res, next) => {
    const result = checkLimit(keyFn(req), { windowMs, max });
    res.set('X-RateLimit-Limit', String(max));
    res.set('X-RateLimit-Remaining', String(result.remaining));
    if (result.limited) {
      res.set('Retry-After', String(Math.ceil((result.resetAt - Date.now()) / 1000)));
      return res.status(429).json({ message });
    }
    next();
  };
}

// Test-only: clears everything (a full-suite reset) or just the keys a
// single test used, so scenarios in the same run don't bleed into each other.
function _resetAll() { buckets.clear(); }
function _reset(key) { buckets.delete(key); }

module.exports = { rateLimit, checkLimit, _resetAll, _reset };
