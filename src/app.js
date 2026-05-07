const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const { metricsMiddleware, metricsRoute } = require('./utils/metrics');

const urlRoutes = require('./routes/url.routes');
const authRoutes = require('./routes/auth.routes');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

// Security & general middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('combined'));
app.use(metricsMiddleware);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/urls', urlRoutes);
app.get('/:shortCode', require('./controllers/redirect.controller').redirect);
app.get('/metrics', metricsRoute);

app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }));

app.use(errorHandler);

module.exports = app;
