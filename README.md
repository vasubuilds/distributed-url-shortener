# Scalable URL Shortener

> Production-grade URL shortener with Redis caching, distributed rate limiting, observability, and horizontal scaling support.

A high-performance REST API for shortening URLs with scalable architecture, cache-optimized redirects, analytics tracking, and infrastructure-level reliability.

---

## Architecture & Design Decisions

```text
Client
   ↓
Nginx (Load Balancer)
   ↓
API Nodes (N Replicas)
   ↓
 ┌───────────────┬───────────────┐
 ↓                               ↓
Redis                        PostgreSQL
(Cache + Rate Limiting)     (Persistent Store)
```

---

## Key Design Decisions

| Concern               | Choice                           | Why                                                 |
| --------------------- | -------------------------------- | --------------------------------------------------- |
| Short code generation | nanoid (Base58, 7 chars)         | Avoids ambiguous characters with ~1.6B combinations |
| Caching               | Redis cache-aside, 1h TTL        | Sub-millisecond redirects without DB hits           |
| Rate limiting         | Redis-backed sliding window      | Shared state across all replicas                    |
| DB Pool               | pg Pool (max 20)                 | Prevents connection exhaustion                      |
| Analytics             | Redis sorted set + async updates | Non-blocking hit counting                           |
| Authentication        | JWT (stateless)                  | Horizontally scalable authentication                |

---

## Horizontal Scaling

```bash
docker compose up --scale api=3
```

Nginx round-robins requests across API replicas.

Redis centralizes:

* caching
* rate limiting
* analytics counters

This allows all API instances to share state without sticky sessions.

---

## Quick Start

```bash
cp .env.example .env
docker compose up -d
node migrations/migrate.js
```

---

## API Reference

### Auth

```http
POST /api/auth/register
POST /api/auth/login
```

---

### URLs (Bearer token required)

```http
POST   /api/urls/shorten
GET    /api/urls
GET    /api/urls/:code/stats
DELETE /api/urls/:code

GET    /:shortCode
```

---

## Observability

```http
GET /health
GET /metrics
```

Prometheus metrics include:

* CPU usage
* memory usage
* request latency
* Redis cache hits/misses

---

## Testing Load

```bash
k6 run --vus 100 --duration 30s script.js
```

Example load test:

```js
import http from 'k6/http';

export default function () {
  http.get('http://localhost:3000/YOUR_CODE');
}
```

---

## Performance Notes

* Redirect P99 latency < 5ms on Redis cache hits
* Cache miss adds ~10–20ms (DB lookup + cache repopulation)
* Partial index `idx_urls_short_code_active` keeps redirect queries fast
* Redis-backed rate limiting works consistently across replicas

---

## Tech Stack

* Node.js
* Express.js
* Redis
* PostgreSQL
* Nginx
* Docker
* Prometheus
* Winston Logger
