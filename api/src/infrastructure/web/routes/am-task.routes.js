const express = require('express');
const router = express.Router();
const amTaskController = require('../controllers/am-task.controller');
const authMiddleware = require('../middlewares/auth.middleware');
const validateUuidParam = require('../middlewares/validate-uuid.middleware');

router.get('/', authMiddleware, amTaskController.list);
router.post('/', authMiddleware, amTaskController.create);
router.patch('/:id', authMiddleware, validateUuidParam('id'), amTaskController.update);
router.delete('/:id', authMiddleware, validateUuidParam('id'), amTaskController.remove);

module.exports = router;
