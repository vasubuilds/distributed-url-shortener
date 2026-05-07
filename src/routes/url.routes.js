const router = require('express').Router();
const urlController = require('../controllers/url.controller');
const authenticate = require('../middlewares/authenticate');
const { shortenLimiter, globalLimiter } = require('../middlewares/rateLimiter');

router.use(authenticate);
router.use(globalLimiter);

router.post('/shorten', shortenLimiter, urlController.shorten);
router.get('/', urlController.listUrls);
router.get('/:code/stats', urlController.getStats);
router.delete('/:code', urlController.deactivate);

module.exports = router;
