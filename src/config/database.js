const { Pool } = require('pg');
const logger = require('../utils/logger');

let pool;

async function connectDB() {
  pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_NAME || 'urlshortener',
    max: 20,                  // connection pool size — tuned for concurrency
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  pool.on('error', (err) => logger.error('Unexpected DB pool error', err));

  // Validate connection
  const client = await pool.connect();
  await client.query('SELECT 1');
  client.release();

  return pool;
}

function getPool() {
  if (!pool) throw new Error('DB not initialized. Call connectDB() first.');
  return pool;
}

module.exports = { connectDB, getPool };
