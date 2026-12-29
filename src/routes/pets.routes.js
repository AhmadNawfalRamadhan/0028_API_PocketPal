const router = require('express').Router();
const ctrl = require('../controllers/pets.controller');
const aktivitas = require('../controllers/activities.controller');
const authenticate = require('../middleware/auth');

router.use(authenticate);

router.get('/', ctrl.list);
router.get('/:id', ctrl.detail);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

// Aktivitas perawatan dan jurnal milik satu hewan
router.get('/:id/activities', aktivitas.list);
router.post('/:id/activities', aktivitas.create);

module.exports = router;