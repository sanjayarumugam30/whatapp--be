const express = require('express');
const router = express.Router();
const { getStatus, sendBulkMessage, getLogs, getDashboardStats, scheduleBulkMessage, getConnectionLogs, logout, getSentClientsForPoster } = require('../controllers/whatsappController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/status', protect, getStatus);
router.post('/logout', protect, logout);
router.post('/bulk-send', protect, sendBulkMessage);
router.post('/schedule-send', protect, scheduleBulkMessage);
router.get('/sent-clients/:posterId', protect, getSentClientsForPoster);
router.get('/logs', protect, getLogs);
router.get('/connection-logs', protect, getConnectionLogs);
router.get('/stats', protect, getDashboardStats);

module.exports = router;
