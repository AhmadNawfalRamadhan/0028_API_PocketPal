const router = require('express').Router();

router.get('/health', (req, res) => {
  res.json({ success: true, data: { status: 'ok' }, message: null });
});

router.use('/auth', require('./auth.routes'));
router.use('/users', require('./users.routes'));
router.use('/species', require('./species.routes'));
router.use('/pets', require('./pets.routes'));
router.use('/items', require('./items.routes'));
router.use('/shop', require('./shop.routes'));
router.use('/inventory', require('./inventory.routes'));
// Rute rewards dan activities ditambahkan di sini

module.exports = router;