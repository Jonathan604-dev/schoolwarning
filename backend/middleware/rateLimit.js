/**
 * Small in-memory rate limiter for public endpoints (per IP by default).
 * Counts are kept per process and reset when the server restarts.
 */
export const rateLimit = ({ windowMs, max, message, keyOf = (req) => req.ip }) => {
  const hits = new Map();

  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const key = keyOf(req);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, message });
    }
    next();
  };
};

const windowMs = 15 * 60 * 1000;
const message = "Too many attempts. Please wait a few minutes and try again.";

export const enrollmentLimiter = [
  rateLimit({ windowMs, max: 60, message }),
  // Stops PIN guessing against one student from many devices.
  rateLimit({
    windowMs,
    max: 10,
    message,
    keyOf: (req) => String(req.body?.regNo || req.body?.studentId || "").trim().toLowerCase().slice(0, 80),
  }),
];

export const loginLimiter = rateLimit({
  windowMs,
  max: 20,
  message,
  keyOf: (req) => `${req.ip}|${String(req.body?.email || "").trim().toLowerCase().slice(0, 150)}`,
});
