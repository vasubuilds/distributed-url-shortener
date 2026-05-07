const Joi = require('joi');
const urlService = require('../services/url.service');

const shortenSchema = Joi.object({
  url: Joi.string().uri().required(),
  customCode: Joi.string().alphanum().min(3).max(20).optional(),
  expiresAt: Joi.date().greater('now').optional(),
});

exports.shorten = async (req, res, next) => {
  try {
    const { error, value } = shortenSchema.validate(req.body);
    if (error) return res.status(400).json({ error: error.details[0].message });

    const shortCode = await urlService.shorten(
      value.url,
      req.user.id,
      value.customCode,
      value.expiresAt
    );

    const shortUrl = `${process.env.BASE_URL || 'http://localhost:3000'}/${shortCode}`;
    res.status(201).json({ shortCode, shortUrl, originalUrl: value.url });
  } catch (err) {
    next(err);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const stats = await urlService.getStats(req.params.code, req.user.id);
    res.json(stats);
  } catch (err) {
    next(err);
  }
};

exports.listUrls = async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;
    const urls = await urlService.listUserUrls(req.user.id, limit, offset);
    res.json({ urls, limit, offset });
  } catch (err) {
    next(err);
  }
};

exports.deactivate = async (req, res, next) => {
  try {
    const url = await urlService.deactivate(req.params.code, req.user.id);
    res.json({ message: 'URL deactivated', url });
  } catch (err) {
    next(err);
  }
};
