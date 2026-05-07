const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { getRedisClient } = require('../config/redis');

/**
 * Sliding-window rate limiter backed by Redis.
 * Enables shared state across horizontally-scaled instances.
 */
function createLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,   // Return rate limit info in `RateLimit-*` headers
    legacyHeaders: false,
    message: { error: message },
    store: new RedisStore({
      // Use a dedicated send command to avoid blocking the main client
      sendCommand: (...args) => getRedisClient().call(...args),
    }),
  });
}

// Shorten endpoint: 20 req / 15 min per IP
exports.shortenLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many URLs shortened. Try again in 15 minutes.',
});

// Global API: 100 req / min per IP
exports.globalLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 100,
  message: 'Too many requests. Slow down.',
});
