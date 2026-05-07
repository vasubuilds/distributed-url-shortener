# Scalable URL Shortener

A production-grade REST API for URL shortening with horizontal scaling support, Redis caching, rate limiting, and observability baked in.

## Architecture & Design Decisions

```
Client → Nginx (load balancer) → API Nodes (N replicas)
                                      ↓          ↓
                                   Redis       PostgreSQL
                              (cache + rate  (persistent
                               limiting)       store)
```

### Key Decisions
| Concern | Choice | Why |
|---|---|---|
| Short code generation | nanoid (Base58, 7 chars) | 57^7 = ~1.6B combinations, avoids ambiguous chars |
| Caching | Redis cache-aside, 1h TTL | Sub-millisecond redirects without hitting DB |
| Rate limiting | Redis-backed sliding window | Shared state across all API replicas |
| DB pool | pg Pool (max 20) | Prevents connection exhaustion under load |
| Analytics | Redis sorted set + async | Non-blocking hit counting |
| Auth | JWT (stateless) | Scales horizontally with no session store |

### Horizontal Scaling
```bash
docker compose up --scale api=3
```
Nginx round-robins requests. Rate limiting and caching are centralized in Redis so all replicas share the same state — no sticky sessions required.

## Quick Start

```bash
cp .env.example .env
docker compose up -d
node migrations/migrate.js   # run once to init schema
```

## API Reference

### Auth
```
POST /api/auth/register   { email, password }
POST /api/auth/login      { email, password }  → { token }
```

### URLs (requires Bearer token)
```
POST   /api/urls/shorten       { url, customCode?, expiresAt? }
GET    /api/urls               list your URLs
GET    /api/urls/:code/stats   analytics for one URL
DELETE /api/urls/:code         deactivate

GET /:shortCode                redirect (the hot path — cached in Redis)
```

### Observability
```
GET /health    liveness probe
GET /metrics   Prometheus metrics (cpu, mem, request latency, cache hits/misses)
```

## Testing Load
```bash
# Install k6 and run a simple load test
k6 run --vus 100 --duration 30s - <<'EOF'
import http from 'k6/http';
export default function () { http.get('http://localhost:3000/YOUR_CODE'); }
EOF
```

## Performance Notes
- Redirect P99 < 5ms when code is in Redis cache
- Cache miss adds ~10–20ms (DB query + cache repopulation)
- DB index `idx_urls_short_code_active` is a partial index covering only active URLs — keeps the index small and fast
