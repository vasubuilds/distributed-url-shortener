const urlService = require('../services/url.service');
const logger = require('../utils/logger');

exports.redirect = async (req, res, next) => {
  try {
    const { shortCode } = req.params;
    const originalUrl = await urlService.resolve(shortCode);

    if (!originalUrl) {
      return res.status(404).json({ error: 'Short URL not found or expired' });
    }

    // 301 = permanent (cached by browsers, reduces server load at scale)
    // 302 = temporary (use if you want full analytics on every hit)
    res.redirect(302, originalUrl);
  } catch (err) {
    next(err);
  }
};
