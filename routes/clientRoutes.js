const express = require('express');
const router = express.Router();
const { getClients, addClient, updateClient, deleteClient, addBulkClients, getAllClients, cleanClients } = require('../controllers/clientController');
const { protect } = require('../middlewares/authMiddleware');

router.route('/')
  .get(protect, getClients)
  .post(protect, addClient);
  
router.post('/bulk', protect, addBulkClients);
router.post('/clean', protect, cleanClients);

router.get('/all', protect, getAllClients);

router.route('/:id')
  .put(protect, updateClient)
  .delete(protect, deleteClient);

module.exports = router;
