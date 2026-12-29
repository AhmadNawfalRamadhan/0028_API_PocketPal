const router = require('express').Router();
const ctrl = require('../controllers/shop.controller');
const authenticate = require('../middleware/auth');

router.post('/purchase', authenticate, ctrl.purchase);

module.exports = router;