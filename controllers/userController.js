const User = require('../models/User');
const whatsappService = require('../services/whatsappService');

const getUsers = async (req, res) => {
  try {
    const users = await User.find({}).select('-password');
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createUser = async (req, res) => {
  const { username, email, password, agencyName, phone, subscriptionStatus } = req.body;
  try {
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }
    const user = await User.create({ 
      username, 
      email, 
      password,
      agencyName: agencyName || '',
      phone: phone || '',
      subscriptionStatus: subscriptionStatus || 'active'
    });
    
    // Initialize WhatsApp client for the new user immediately
    try {
      whatsappService.initialize(user._id);
    } catch(err) {
      console.error('Failed to init whatsapp for new user', err);
    }
    
    res.status(201).json({ _id: user._id, username: user.username, email: user.email, agencyName: user.agencyName });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    await user.deleteOne();
    
    try {
      if (whatsappService.destroy) {
        await whatsappService.destroy(user._id);
      }
    } catch(err) {
      console.error('Failed to destroy whatsapp client', err);
    }
    
    res.json({ message: 'User removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({
      minDelay: 15,
      maxDelay: 30,
      enableSimulateTyping: true,
      enableSpintax: true,
      batchSize: 5,
      batchDelay: 120,
      saveProofToSelf: false,
      ...(user.antiBanSettings ? user.antiBanSettings.toObject() : {})
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (user) {
      console.log('[Settings DEBUG] Received update request. Body:', req.body);
      user.antiBanSettings = {
        minDelay: req.body.minDelay ?? 15,
        maxDelay: req.body.maxDelay ?? 30,
        enableSimulateTyping: req.body.enableSimulateTyping ?? true,
        enableSpintax: req.body.enableSpintax ?? true,
        batchSize: req.body.batchSize ?? 5,
        batchDelay: req.body.batchDelay ?? 120,
        saveProofToSelf: req.body.saveProofToSelf ?? false
      };
      await user.save();
      console.log('[Settings DEBUG] Saved antiBanSettings to database:', user.antiBanSettings);
      res.json({ message: 'Settings updated successfully', settings: user.antiBanSettings });
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getUsers, createUser, deleteUser, getSettings, updateSettings };
