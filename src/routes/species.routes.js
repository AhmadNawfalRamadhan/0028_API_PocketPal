const router = require('express').Router();
const ctrl = require('../controllers/species.controller');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/role');

router.use(authenticate);

// Semua pengguna terautentikasi
router.get('/', ctrl.list);
router.get('/:id', ctrl.detail);

// Khusus Admin
router.post('/', requireRole('ADMIN'), ctrl.create);
router.put('/:id', requireRole('ADMIN'), ctrl.update);
router.delete('/:id', requireRole('ADMIN'), ctrl.remove);

module.exports = router;