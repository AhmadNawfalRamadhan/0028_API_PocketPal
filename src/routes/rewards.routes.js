const router = require('express').Router();
const ctrl = require('../controllers/rewards.controller');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/role');

router.use(authenticate);

// Semua pengguna terautentikasi
router.get('/', ctrl.list);
router.post('/:id/claim', ctrl.claim);

// Khusus Admin
router.post('/', requireRole('ADMIN'), ctrl.create);
router.put('/:id', requireRole('ADMIN'), ctrl.update);
router.delete('/:id', requireRole('ADMIN'), ctrl.remove);

module.exports = router;