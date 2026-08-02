const whatsappService = require('../services/whatsappService');
const MessageLog = require('../models/MessageLog');
const Client = require('../models/Client');
const Poster = require('../models/Poster');
const User = require('../models/User');
const { formatMessage } = require('../services/messageFormatter');
const path = require('path');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const getStatus = (req, res) => {
  const status = whatsappService.getStatus(req.user._id);
  res.json({ connected: status });
};

const sendBulkMessage = async (req, res) => {
  const { clientIds, reportId, posterId } = req.body;

  try {
    const targetId = posterId || reportId;
    const poster = await Poster.findById(targetId);
    if (!poster) return res.status(404).json({ message: 'Poster not found' });

    const clientQuery = req.user.role === 'admin'
      ? { _id: { $in: clientIds }, isActive: true }
      : { _id: { $in: clientIds }, isActive: true, user: req.user._id };
    const clients = await Client.find(clientQuery);
    
    const user = await User.findById(req.user._id);
    const settings = user?.antiBanSettings || {
      minDelay: 15,
      maxDelay: 30,
      enableSimulateTyping: true,
      enableSpintax: true,
      batchSize: 5,
      batchDelay: 120
    };

    let successCount = 0;
    let failCount = 0;
    let sentInBatch = 0;

    let isFirst = true;
    for (let client of clients) {
      if (!isFirst) {
        if (settings.batchSize > 0 && sentInBatch >= settings.batchSize) {
          const cooldownMs = (settings.batchDelay || 120) * 1000;
          console.log(`Anti-Ban: Reached batch size of ${settings.batchSize}. Cooling down for ${settings.batchDelay} seconds...`);
          await delay(cooldownMs);
          sentInBatch = 0;
        } else {
          const minMs = (settings.minDelay || 15) * 1000;
          const maxMs = (settings.maxDelay || 30) * 1000;
          const waitTime = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
          console.log(`Waiting for ${waitTime / 1000} seconds before sending next message to avoid WhatsApp ban...`);
          await delay(waitTime);
        }
      }
      isFirst = false;
      sentInBatch++;

      let messageText = `*${poster.title}*\n${poster.description || ''}`;
      
      // Resolve placeholders & Spintax if enabled
      if (settings.enableSpintax) {
        messageText = formatMessage(messageText, client);
      }

      let buttonsArr = [];
      if (poster.instagramLink) buttonsArr.push({ body: 'Instagram', url: poster.instagramLink });
      if (poster.youtubeLink) buttonsArr.push({ body: 'YouTube', url: poster.youtubeLink });

      try {
        if (poster.fileUrl) {
          const filePath = path.join(__dirname, '..', poster.fileUrl);
          await whatsappService.sendMedia(req.user._id, client.whatsappNumber, filePath, messageText, buttonsArr);
        } else {
          await whatsappService.sendMessage(req.user._id, client.whatsappNumber, messageText, buttonsArr);
        }

        await MessageLog.create({
          client: client._id,
          report: poster._id,
          user: req.user._id,
          status: 'sent'
        });
        successCount++;
      } catch (error) {
        console.error(`Failed to send to ${client.whatsappNumber}:`, error);
        await MessageLog.create({
          client: client._id,
          report: poster._id,
          user: req.user._id,
          status: 'failed',
          errorMsg: error.message
        });
        failCount++;
      }
    }

    res.json({ message: 'Bulk send complete', successCount, failCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getLogs = async (req, res) => {
  try {
    const logs = await MessageLog.find({ user: req.user._id })
      .populate('client', 'name leadBy whatsappNumber')
      .populate('report', 'title')
      .sort({ sentAt: -1 });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getDashboardStats = async (req, res) => {
  try {
    const totalClients = await Client.countDocuments({ isActive: true, user: req.user._id });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const postersSentToday = await MessageLog.countDocuments({ sentAt: { $gte: today }, status: 'sent', user: req.user._id });
    const totalLogs = await MessageLog.countDocuments({ user: req.user._id });
    const totalSent = await MessageLog.countDocuments({ status: 'sent', user: req.user._id });
    const successRate = totalLogs > 0 ? ((totalSent / totalLogs) * 100).toFixed(2) : 0;

    res.json({ totalClients, postersSentToday, reportsSentToday: postersSentToday, successRate });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const scheduleBulkMessage = async (req, res) => {
  const { clientIds, reportId, posterId, scheduledFor } = req.body;

  try {
    const targetId = posterId || reportId;
    const poster = await Poster.findById(targetId);
    if (!poster) return res.status(404).json({ message: 'Poster not found' });

    const clientQuery = req.user.role === 'admin'
      ? { _id: { $in: clientIds }, isActive: true }
      : { _id: { $in: clientIds }, isActive: true, user: req.user._id };
    const clients = await Client.find(clientQuery);
    
    let scheduledCount = 0;

    for (let client of clients) {
      await MessageLog.create({
        client: client._id,
        report: poster._id,
        user: req.user._id,
        status: 'scheduled',
        scheduledFor: new Date(scheduledFor)
      });
      scheduledCount++;
    }

    res.json({ message: `Successfully scheduled ${scheduledCount} messages.`, scheduledCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getConnectionLogs = async (req, res) => {
  try {
    const ConnectionLog = require('../models/ConnectionLog');
    const logs = await ConnectionLog.find({ user: req.user._id }).sort({ timestamp: -1 }).limit(50);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const logout = async (req, res) => {
  try {
    await whatsappService.destroy(req.user._id);
    
    const ConnectionLog = require('../models/ConnectionLog');
    await ConnectionLog.create({ 
      user: req.user._id, 
      action: 'LOGOUT', 
      details: 'User initiated logout / disconnect' 
    });

    // Reinitialize to generate a new QR code
    setTimeout(() => {
      whatsappService.initialize(req.user._id, req.app.get('io'));
    }, 1500);

    res.json({ message: 'Disconnected successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getSentClientsForPoster = async (req, res) => {
  const { posterId } = req.params;
  try {
    const logs = await MessageLog.find({
      report: posterId,
      user: req.user._id,
      status: { $in: ['sent', 'scheduled'] }
    }).select('client');
    const sentClientIds = [...new Set(logs.map(log => log.client.toString()))];
    res.json(sentClientIds);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getStatus, sendBulkMessage, getLogs, getDashboardStats, scheduleBulkMessage, getConnectionLogs, logout, getSentClientsForPoster };
