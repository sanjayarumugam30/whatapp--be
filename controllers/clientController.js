const Client = require('../models/Client');
const whatsappService = require('../services/whatsappService');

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
    const isReady = whatsappService.getStatus(req.user._id);
    if (!isReady) {
      return res.status(400).json({ message: 'Please connect your WhatsApp account first in the WhatsApp Connection tab to validate numbers.' });
    }

    // Clean and check WhatsApp registration
    let cleanedNumber = whatsappNumber.replace(/\D/g, '');
    if (cleanedNumber.length === 10) {
      cleanedNumber = '91' + cleanedNumber;
    }

    const isRegistered = await whatsappService.isRegisteredNumber(req.user._id, cleanedNumber);
    if (!isRegistered) {
      return res.status(400).json({ message: 'This number is not registered on WhatsApp.' });
    }

    const clientExists = await Client.findOne({ whatsappNumber: cleanedNumber, user: req.user._id });
    if (clientExists) {
      return res.status(400).json({ message: 'Client with this WhatsApp number already exists.' });
    }

    const client = await Client.create({ 
      name, 
      leadBy: leadBy || company || 'Official', 
      whatsappNumber: cleanedNumber, 
      user: req.user._id 
    });
    res.status(201).json(client);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Client with this WhatsApp number already exists.' });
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
        const isReady = whatsappService.getStatus(req.user._id);
        if (!isReady) {
          return res.status(400).json({ message: 'Please connect your WhatsApp account first in the WhatsApp Connection tab to validate numbers.' });
        }

        // Clean and check WhatsApp registration
        let cleanedNumber = req.body.whatsappNumber.replace(/\D/g, '');
        if (cleanedNumber.length === 10) {
          cleanedNumber = '91' + cleanedNumber;
        }

        const isRegistered = await whatsappService.isRegisteredNumber(req.user._id, cleanedNumber);
        if (!isRegistered) {
          return res.status(400).json({ message: 'This number is not registered on WhatsApp.' });
        }

        const clientExists = await Client.findOne({ whatsappNumber: cleanedNumber, user: client.user });
        if (clientExists) {
          return res.status(400).json({ message: 'Client with this WhatsApp number already exists.' });
        }
        
        req.body.whatsappNumber = cleanedNumber;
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
      return res.status(400).json({ message: 'Client with this WhatsApp number already exists.' });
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
    const isReady = whatsappService.getStatus(req.user._id);
    if (!isReady) {
      return res.status(400).json({ message: 'Please connect your WhatsApp account first in the WhatsApp Connection tab to validate numbers.' });
    }

    let successCount = 0;
    let failCount = 0;

    for (const clientData of clients) {
      try {
        const { name, leadBy, company, whatsappNumber } = clientData;
        if (!name || !whatsappNumber) {
          failCount++;
          continue;
        }

        // Clean and format whatsappNumber to match database format
        let cleanedNumber = String(whatsappNumber).replace(/\D/g, '');
        if (cleanedNumber.length === 10) {
          cleanedNumber = '91' + cleanedNumber;
        }

        const isRegistered = await whatsappService.isRegisteredNumber(req.user._id, cleanedNumber);
        if (!isRegistered) {
          failCount++;
          continue; // Skip number if not on WhatsApp
        }

        const exists = await Client.findOne({ whatsappNumber: cleanedNumber, user: req.user._id });
        if (!exists) {
          await Client.create({ 
            name, 
            leadBy: leadBy || company || 'Official', 
            whatsappNumber: cleanedNumber, 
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

// Clean clients: check all existing clients on WhatsApp, remove those who are not registered
const cleanClients = async (req, res) => {
  try {
    const isReady = whatsappService.getStatus(req.user._id);
    if (!isReady) {
      return res.status(400).json({ message: 'Please connect your WhatsApp account first in the WhatsApp Connection tab to verify contacts.' });
    }

    const clients = await Client.find({ user: req.user._id });
    let removedCount = 0;

    for (const client of clients) {
      try {
        const isRegistered = await whatsappService.isRegisteredNumber(req.user._id, client.whatsappNumber);
        if (!isRegistered) {
          await Client.deleteOne({ _id: client._id });
          removedCount++;
        }
      } catch (err) {
        console.error(`Error checking client ${client.name} during cleanup:`, err);
      }
    }

    res.json({ message: 'Cleanup complete', removedCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getClients, addClient, updateClient, deleteClient, addBulkClients, getAllClients, cleanClients };
