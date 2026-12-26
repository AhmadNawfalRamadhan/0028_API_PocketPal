const router = require('express').Router();
const ctrl = require('../controllers/users.controller');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/role');

router.use(authenticate);

// Milik sendiri (USER dan ADMIN)
router.get('/me', ctrl.me);
router.put('/me', ctrl.updateMe);
router.put('/me/password', ctrl.changePassword);
router.delete('/me', ctrl.deleteMe);

// Khusus Admin
router.get('/', requireRole('ADMIN'), ctrl.list);
router.put('/:id/role', requireRole('ADMIN'), ctrl.setRole);
router.delete('/:id', requireRole('ADMIN'), ctrl.remove);

module.exports = router;