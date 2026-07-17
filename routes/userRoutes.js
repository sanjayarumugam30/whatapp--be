const express = require('express');
const router = express.Router();
const { getUsers, createUser, deleteUser, getSettings, updateSettings } = require('../controllers/userController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', protect, getUsers);
router.post('/', protect, createUser);
router.delete('/:id', protect, deleteUser);

router.get('/settings', protect, getSettings);
router.put('/settings', protect, updateSettings);

module.exports = router;
