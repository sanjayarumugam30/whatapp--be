const MessageLog = require('../models/MessageLog');
const Poster = require('../models/Poster');
const Client = require('../models/Client');
const User = require('../models/User');
const whatsappService = require('./whatsappService');
const { formatMessage } = require('./messageFormatter');
const path = require('path');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const startCron = () => {
  // Check every 1 minute
  setInterval(async () => {
    try {
      const now = new Date();
      
      // Find all scheduled messages that are due or overdue
      const scheduledLogs = await MessageLog.find({
        status: 'scheduled',
        scheduledFor: { $lte: now }
      }).populate('client').populate('report');

      if (scheduledLogs.length > 0) {
        console.log(`Found ${scheduledLogs.length} scheduled messages to send.`);
      }

      // Group logs by user so we can track batch sizes per user session
      const userSentMap = new Map();

      let isFirst = true;
      for (let log of scheduledLogs) {
        if (!log.user) continue;
        const userId = log.user.toString();

        // Fetch user specific settings
        const user = await User.findById(log.user);
        const settings = user?.antiBanSettings || {
          minDelay: 15,
          maxDelay: 30,
          enableSimulateTyping: true,
          enableSpintax: true,
          batchSize: 5,
          batchDelay: 120
        };

        if (!isFirst) {
          const sentInBatch = userSentMap.get(userId) || 0;
          if (settings.batchSize > 0 && sentInBatch >= settings.batchSize) {
            const cooldownMs = (settings.batchDelay || 120) * 1000;
            console.log(`Cron Anti-Ban: Reached batch size of ${settings.batchSize} for user ${userId}. Cooling down for ${settings.batchDelay} seconds...`);
            await delay(cooldownMs);
            userSentMap.set(userId, 0);
          } else {
            const minMs = (settings.minDelay || 15) * 1000;
            const maxMs = (settings.maxDelay || 30) * 1000;
            const waitTime = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
            console.log(`Cron Safety: Waiting for ${waitTime / 1000} seconds before sending next scheduled message...`);
            await delay(waitTime);
          }
        }
        isFirst = false;
        userSentMap.set(userId, (userSentMap.get(userId) || 0) + 1);

        try {
          const client = log.client;
          const report = log.report;

          if (!client || !report || !client.isActive) {
            log.status = 'failed';
            log.errorMsg = 'Client inactive or data missing';
            await log.save();
            continue;
          }

          let messageText = `*${report.title}*\n${report.description || ''}`;
          if (report.instagramLink) messageText += `\n\nInstagram: ${report.instagramLink}`;
          if (report.youtubeLink) messageText += `\nYouTube: ${report.youtubeLink}`;

          // Format with spintax & placeholders
          if (settings.enableSpintax) {
            messageText = formatMessage(messageText, client);
          }

          if (report.fileUrl) {
            const filePath = path.join(__dirname, '..', report.fileUrl);
            await whatsappService.sendMedia(log.user, client.whatsappNumber, filePath, messageText);
          } else {
            await whatsappService.sendMessage(log.user, client.whatsappNumber, messageText);
          }

          log.status = 'sent';
          log.sentAt = new Date();
          await log.save();
          console.log(`Successfully sent scheduled message to ${client.whatsappNumber}`);
        } catch (error) {
          console.error(`Failed to send scheduled message to ${log.client?.whatsappNumber}:`, error);
          log.status = 'failed';
          log.errorMsg = error.message;
          await log.save();
        }
      }
    } catch (err) {
      console.error('Error in cron service:', err);
    }
  }, 60 * 1000); // Run every 60 seconds
};

module.exports = { startCron };
