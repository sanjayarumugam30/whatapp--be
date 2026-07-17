const Client = require('../models/Client');

// Get all clients
const getClients = async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? {} : { user: req.user._id };
    const clients = await Client.find(query);
    res.json(clients);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Add new client
const addClient = async (req, res) => {
  const { name, leadBy, company, whatsappNumber } = req.body;
  try {
    const clientExists = await Client.findOne({ whatsappNumber, user: req.user._id });
    if (clientExists) {
      return res.status(400).json({ message: 'Client with this WhatsApp number already exists' });
    }
    const client = await Client.create({ 
      name, 
      leadBy: leadBy || company || 'Official', 
      whatsappNumber, 
      user: req.user._id 
    });
    res.status(201).json(client);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Client with this WhatsApp number already exists' });
    }
    res.status(500).json({ message: error.message });
  }
};

// Update client
const updateClient = async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
    const client = await Client.findOne(query);
    if (client) {
      if (req.body.whatsappNumber && req.body.whatsappNumber !== client.whatsappNumber) {
        const clientExists = await Client.findOne({ whatsappNumber: req.body.whatsappNumber, user: client.user });
        if (clientExists) {
          return res.status(400).json({ message: 'Client with this WhatsApp number already exists' });
        }
      }

      client.name = req.body.name || client.name;
      client.leadBy = req.body.leadBy || req.body.company || client.leadBy;
      client.whatsappNumber = req.body.whatsappNumber || client.whatsappNumber;
      client.isActive = req.body.isActive !== undefined ? req.body.isActive : client.isActive;
      
      const updatedClient = await client.save();
      res.json(updatedClient);
    } else {
      res.status(404).json({ message: 'Client not found' });
    }
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Client with this WhatsApp number already exists' });
    }
    res.status(500).json({ message: error.message });
  }
};

// Delete client
const deleteClient = async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
    const client = await Client.findOne(query);
    if (client) {
      await Client.deleteOne({ _id: client._id });
      res.json({ message: 'Client removed' });
    } else {
      res.status(404).json({ message: 'Client not found' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Bulk add clients
const addBulkClients = async (req, res) => {
  const clients = req.body;
  if (!Array.isArray(clients) || clients.length === 0) {
    return res.status(400).json({ message: 'No clients provided' });
  }

  try {
    let successCount = 0;
    let failCount = 0;

    for (const clientData of clients) {
      try {
        const { name, leadBy, company, whatsappNumber } = clientData;
        const exists = await Client.findOne({ whatsappNumber, user: req.user._id });
        if (!exists) {
          await Client.create({ 
            name, 
            leadBy: leadBy || company || 'Official', 
            whatsappNumber, 
            user: req.user._id 
          });
          successCount++;
        } else {
          failCount++; // Skip if exists
        }
      } catch (err) {
        failCount++;
      }
    }

    res.status(201).json({ message: 'Bulk import complete', successCount, failCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get all clients across the system (admin only)
const getAllClients = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Admin only.' });
    }
    const clients = await Client.find({}).populate('user', 'username email');
    res.json(clients);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getClients, addClient, updateClient, deleteClient, addBulkClients, getAllClients };
