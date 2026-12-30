const router = require('express').Router();
const ctrl = require('../controllers/activities.controller');
const authenticate = require('../middleware/auth');

router.use(authenticate);

router.put('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

module.exports = router;