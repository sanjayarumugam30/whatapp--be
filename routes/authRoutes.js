const express = require('express');
const router = express.Router();
const { loginAdmin, createInitialAdmin } = require('../controllers/authController');

router.post('/login', loginAdmin);
router.post('/init', createInitialAdmin); // Used only once to create first admin

module.exports = router;
