const client = require('prom-client');

// Collect default Node.js metrics (CPU, memory, event loop lag)
client.collectDefaultMetrics({ prefix: 'url_shortener_' });

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
});

const redirectCounter = new client.Counter({
  name: 'url_redirects_total',
  help: 'Total number of successful redirects',
  labelNames: ['short_code'],
});

const cacheHitCounter = new client.Counter({
  name: 'cache_hits_total',
  help: 'Total Redis cache hits for URL resolution',
});

const cacheMissCounter = new client.Counter({
  name: 'cache_misses_total',
  help: 'Total Redis cache misses for URL resolution',
});

function metricsMiddleware(req, res, next) {
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    end({ method: req.method, route: req.route?.path || req.path, status_code: res.statusCode });
  });
  next();
}

async function metricsRoute(req, res) {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
}

module.exports = { metricsMiddleware, metricsRoute, redirectCounter, cacheHitCounter, cacheMissCounter };
