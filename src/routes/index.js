const router = require('express').Router();

router.get('/health', (req, res) => {
  res.json({ success: true, data: { status: 'ok' }, message: null });
});

router.use('/auth', require('./auth.routes'));
router.use('/users', require('./users.routes'));
// Rute pets, items, shop, inventory, rewards, species ditambahkan di sini

module.exports = router;