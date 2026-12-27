const router = require('express').Router();

router.get('/health', (req, res) => {
  res.json({ success: true, data: { status: 'ok' }, message: null });
});

router.use('/auth', require('./auth.routes'));
router.use('/users', require('./users.routes'));
router.use('/species', require('./species.routes'));
router.use('/pets', require('./pets.routes'));
// Rute items, shop, inventory, rewards, activities ditambahkan di sini

module.exports = router;