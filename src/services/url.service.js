const { customAlphabet } = require('nanoid');
const { getPool } = require('../config/database');
const { getRedisClient } = require('../config/redis');
const logger = require('../utils/logger');

// Base58 — avoids ambiguous chars (0, O, l, I) for readable short codes
const nanoid = customAlphabet('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', 7);

const CACHE_TTL = 3600;         // 1 hour TTL for Redis
const CACHE_PREFIX = 'url:';    // key namespace

class UrlService {
  /**
   * Shorten a URL. Idempotent — same user + URL returns same code.
   */
  async shorten(originalUrl, userId, customCode = null, expiresAt = null) {
    const pool = getPool();
    const redis = getRedisClient();

    // Check if this user already shortened this URL (idempotency)
    const existing = await pool.query(
      'SELECT short_code FROM urls WHERE original_url = $1 AND user_id = $2 AND (expires_at IS NULL OR expires_at > NOW())',
      [originalUrl, userId]
    );
    if (existing.rows.length > 0) return existing.rows[0].short_code;

    const shortCode = customCode || nanoid();

    // Check custom code collision
    if (customCode) {
      const collision = await pool.query('SELECT 1 FROM urls WHERE short_code = $1', [customCode]);
      if (collision.rows.length > 0) throw new Error('Custom code already taken');
    }

    await pool.query(
      `INSERT INTO urls (short_code, original_url, user_id, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [shortCode, originalUrl, userId, expiresAt]
    );

    // Warm the cache immediately after write
    await redis.set(`${CACHE_PREFIX}${shortCode}`, originalUrl, 'EX', CACHE_TTL);

    logger.info({ shortCode, userId }, 'URL shortened');
    return shortCode;
  }

  /**
   * Resolve a short code → original URL.
   * Cache-aside: Redis → Postgres fallback.
   */
  async resolve(shortCode) {
    const redis = getRedisClient();
    const pool = getPool();

    // 1. Cache hit
    const cached = await redis.get(`${CACHE_PREFIX}${shortCode}`);
    if (cached) {
      logger.debug({ shortCode }, 'Cache HIT');
      this._incrementHitAsync(shortCode);   // non-blocking analytics
      return cached;
    }

    // 2. Cache miss — query DB
    logger.debug({ shortCode }, 'Cache MISS');
    const result = await pool.query(
      `SELECT original_url FROM urls
       WHERE short_code = $1 AND is_active = TRUE
         AND (expires_at IS NULL OR expires_at > NOW())`,
      [shortCode]
    );

    if (result.rows.length === 0) return null;

    const originalUrl = result.rows[0].original_url;

    // Re-populate cache
    await redis.set(`${CACHE_PREFIX}${shortCode}`, originalUrl, 'EX', CACHE_TTL);

    this._incrementHitAsync(shortCode);
    return originalUrl;
  }

  /**
   * Fire-and-forget analytics counter stored in Redis sorted set.
   * Batch-flush to DB via a background job (not shown here for brevity).
   */
  _incrementHitAsync(shortCode) {
    const redis = getRedisClient();
    redis.zincrby('url:hits', 1, shortCode).catch((err) =>
      logger.warn({ err }, 'Hit counter failed')
    );
  }

  async getStats(shortCode, userId) {
    const pool = getPool();
    const redis = getRedisClient();

    const row = await pool.query(
      'SELECT * FROM urls WHERE short_code = $1 AND user_id = $2',
      [shortCode, userId]
    );
    if (row.rows.length === 0) throw new Error('Not found');

    const hits = await redis.zscore('url:hits', shortCode);

    return { ...row.rows[0], hits: parseInt(hits || 0) };
  }

  async deactivate(shortCode, userId) {
    const pool = getPool();
    const redis = getRedisClient();

    const result = await pool.query(
      'UPDATE urls SET is_active = FALSE WHERE short_code = $1 AND user_id = $2 RETURNING *',
      [shortCode, userId]
    );
    if (result.rows.length === 0) throw new Error('Not found or unauthorized');

    await redis.del(`${CACHE_PREFIX}${shortCode}`);
    return result.rows[0];
  }

  async listUserUrls(userId, limit = 20, offset = 0) {
    const pool = getPool();
    const result = await pool.query(
      `SELECT short_code, original_url, created_at, expires_at, is_active
       FROM urls WHERE user_id = $1
       ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  }
}

module.exports = new UrlService();
