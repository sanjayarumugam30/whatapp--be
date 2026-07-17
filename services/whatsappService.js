const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const ConnectionLog = require('../models/ConnectionLog');
const User = require('../models/User');

const clients = new Map();
const isReadyMap = new Map();
const qrCodesMap = new Map();
let globalIo = null;

const initialize = (userId, io) => {
  if (io) globalIo = io; // Save reference to io
  const currentIo = io || globalIo;

  if (clients.has(userId.toString())) return;

  const client = new Client({
    authStrategy: new LocalAuth({ clientId: userId.toString() }),
    puppeteer: {
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    },
    webVersionCache: {
      type: 'remote',
      remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html'
    }
  });

  clients.set(userId.toString(), client);
  isReadyMap.set(userId.toString(), false);

  client.on('qr', async (qr) => {
    console.log(`QR RECEIVED for user ${userId}, generating base64...`);
    try {
      const qrCodeBase64 = await qrcode.toDataURL(qr);
      qrCodesMap.set(userId.toString(), qrCodeBase64);
      if (currentIo) currentIo.to(userId.toString()).emit('qr', qrCodeBase64);
    } catch (err) {
      console.error('Failed to generate QR base64', err);
    }
  });

  client.on('ready', async () => {
    console.log(`WhatsApp Client is ready for user ${userId}!`);
    isReadyMap.set(userId.toString(), true);
    qrCodesMap.delete(userId.toString());
    try {
      await ConnectionLog.create({ user: userId, action: 'LOGIN', details: 'Client connected and ready' });
    } catch (err) {
      console.error('Failed to save connection log', err);
    }
    if (currentIo) currentIo.to(userId.toString()).emit('ready', { status: 'connected' });
  });

  client.on('authenticated', () => {
    console.log(`WhatsApp Client Authenticated for user ${userId}`);
    if (currentIo) currentIo.to(userId.toString()).emit('authenticated', { status: 'authenticated' });
  });

  client.on('auth_failure', async msg => {
    console.error(`WhatsApp AUTHENTICATION FAILURE for user ${userId}`, msg);
    isReadyMap.set(userId.toString(), false);
    try {
      await ConnectionLog.create({ user: userId, action: 'ERROR', details: `Auth failure: ${msg}` });
    } catch (err) {
      console.error('Failed to save connection log', err);
    }
    if (currentIo) currentIo.to(userId.toString()).emit('auth_failure', { message: msg });
  });

  client.on('disconnected', async (reason) => {
    console.log(`WhatsApp Client was disconnected for user ${userId}`, reason);
    isReadyMap.set(userId.toString(), false);
    qrCodesMap.delete(userId.toString());
    try {
      await ConnectionLog.create({ user: userId, action: 'LOGOUT', details: `Disconnected: ${reason}` });
    } catch (err) {
      console.error('Failed to save connection log', err);
    }
    if (currentIo) currentIo.to(userId.toString()).emit('disconnected', { reason });
  });

  client.initialize().catch(err => {
    console.error(`Failed to initialize WhatsApp client for user ${userId}:`, err);
  });
};

const getStatus = (userId) => {
  return isReadyMap.get(userId.toString()) || false;
};

const getQrCode = (userId) => {
  return qrCodesMap.get(userId.toString()) || null;
};

const sendMessage = async (userId, number, text, buttonsArr = []) => {
  const isReady = getStatus(userId);
  if (!isReady) throw new Error('WhatsApp client not ready for this user');
  const client = clients.get(userId.toString());
  
  // Format number: remove +, spaces, and append @c.us
  let cleanedNumber = number.replace(/\D/g, '');
  // Default to India country code if only 10 digits are provided
  if (cleanedNumber.length === 10) {
    cleanedNumber = '91' + cleanedNumber;
  }
  const formattedNumber = cleanedNumber + '@c.us';

  // Retrieve user settings for simulating typing
  let simulateTyping = true;
  try {
    const user = await User.findById(userId);
    if (user && user.antiBanSettings) {
      simulateTyping = user.antiBanSettings.enableSimulateTyping;
    }
  } catch (err) {
    console.error('Error fetching user settings for typing simulation', err);
  }

  if (simulateTyping) {
    try {
      const chat = await client.getChatById(formattedNumber);
      if (chat) {
        await chat.sendStateTyping();
        // Simulate typing for a random short interval (2 to 4 seconds)
        const typingTime = Math.floor(Math.random() * 2000) + 2000;
        await new Promise(resolve => setTimeout(resolve, typingTime));
        await chat.clearState();
      }
    } catch (err) {
      console.log('Could not simulate typing state:', err.message);
    }
  }

  let formattedText = text;
  if (buttonsArr && buttonsArr.length > 0) {
    buttonsArr.forEach(btn => {
      if (btn.url) {
        formattedText += `\n\n*${btn.body || 'Link'}:* ${btn.url}`;
      } else if (btn.body) {
        formattedText += `\n\n*${btn.body}*`;
      }
    });
  }

  return await client.sendMessage(formattedNumber, formattedText);
};

const sendMedia = async (userId, number, filePath, text = '', buttonsArr = []) => {
  const isReady = getStatus(userId);
  if (!isReady) throw new Error('WhatsApp client not ready for this user');
  const client = clients.get(userId.toString());

  let cleanedNumber = number.replace(/\D/g, '');
  if (cleanedNumber.length === 10) {
    cleanedNumber = '91' + cleanedNumber;
  }
  const formattedNumber = cleanedNumber + '@c.us';
  const media = MessageMedia.fromFilePath(filePath);

  // Retrieve user settings for simulating typing
  let simulateTyping = true;
  try {
    const user = await User.findById(userId);
    if (user && user.antiBanSettings) {
      simulateTyping = user.antiBanSettings.enableSimulateTyping;
    }
  } catch (err) {
    console.error('Error fetching user settings for typing simulation', err);
  }

  if (simulateTyping) {
    try {
      const chat = await client.getChatById(formattedNumber);
      if (chat) {
        await chat.sendStateTyping();
        // Simulate typing for a random short interval (2 to 4 seconds)
        const typingTime = Math.floor(Math.random() * 2000) + 2000;
        await new Promise(resolve => setTimeout(resolve, typingTime));
        await chat.clearState();
      }
    } catch (err) {
      console.log('Could not simulate typing state:', err.message);
    }
  }

  let formattedText = text;
  if (buttonsArr && buttonsArr.length > 0) {
    buttonsArr.forEach(btn => {
      if (btn.url) {
        formattedText += `\n\n*${btn.body || 'Link'}:* ${btn.url}`;
      } else if (btn.body) {
        formattedText += `\n\n*${btn.body}*`;
      }
    });
  }

  return await client.sendMessage(formattedNumber, media, { caption: formattedText });
};

const destroy = async (userId) => {
  if (clients.has(userId.toString())) {
    try {
      const client = clients.get(userId.toString());
      await client.destroy();
    } catch(err) {
      console.error('Error destroying client:', err);
    }
    clients.delete(userId.toString());
    isReadyMap.delete(userId.toString());
    qrCodesMap.delete(userId.toString());
  }
};

module.exports = {
  initialize,
  getStatus,
  getQrCode,
  sendMessage,
  sendMedia,
  destroy,
  clients
};
