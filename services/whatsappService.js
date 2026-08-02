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
      remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/{version}.html',
      strict: false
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

  // Retrieve user settings for simulating typing and sending proof
  let simulateTyping = true;
  let saveProofToSelf = false;
  let enableRandomRef = true;
  try {
    const user = await User.findById(userId);
    if (user && user.antiBanSettings) {
      simulateTyping = user.antiBanSettings.enableSimulateTyping;
      saveProofToSelf = user.antiBanSettings.saveProofToSelf || false;
      enableRandomRef = user.antiBanSettings.enableRandomRef !== false;
    }
  } catch (err) {
    console.error('Error fetching user settings', err);
  }

  // Load chat to guarantee synchronization with phone history
  let chat = null;
  try {
    chat = await client.getChatById(formattedNumber);
  } catch (err) {
    console.warn(`Could not fetch chat for ${formattedNumber}:`, err.message);
  }

  if (simulateTyping && chat) {
    try {
      await chat.sendStateTyping();
      // Simulate typing for a random safe interval (1.5s to 3.5s) to look completely human
      const typingTime = Math.floor(Math.random() * 2000) + 1500;
      await new Promise(resolve => setTimeout(resolve, typingTime));
      await chat.clearState();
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

  // Append a unique random reference signature to make each text message unique and avoid WhatsApp template detection
  if (enableRandomRef) {
    const randomRef = Math.random().toString(36).substring(2, 7).toUpperCase();
    formattedText += `\n\n_Ref: #${randomRef}_`;
  }

  // Send message through chat session to ensure it appears in user's sent chat history on phone
  const sentMsg = chat 
    ? await chat.sendMessage(formattedText) 
    : await client.sendMessage(formattedNumber, formattedText);

  if (saveProofToSelf) {
    try {
      const selfJid = client.info?.wid?._serialized;
      console.log(`[Proof Sync DEBUG] sendMessage - saveProofToSelf is true. Self JID is: ${selfJid}`);
      if (selfJid) {
        const proofText = `*📋 Sent Message Proof*\n*To:* ${number}\n*Status:* Sent Successfully\n\n${formattedText}`;
        await client.sendMessage(selfJid, proofText);
        console.log(`[Proof Sync DEBUG] sendMessage - Proof message successfully sent to self (${selfJid}).`);
      } else {
        console.warn(`[Proof Sync DEBUG] sendMessage - selfJid could not be found in client.info:`, client.info);
      }
    } catch (err) {
      console.error('[Proof Sync DEBUG] sendMessage - Failed to send proof message to self:', err);
    }
  } else {
    console.log(`[Proof Sync DEBUG] sendMessage - saveProofToSelf is false. Skipping proof to self.`);
  }

  return sentMsg;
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

  // Retrieve user settings for simulating typing and sending proof
  let simulateTyping = true;
  let saveProofToSelf = false;
  let enableRandomRef = true;
  try {
    const user = await User.findById(userId);
    if (user && user.antiBanSettings) {
      simulateTyping = user.antiBanSettings.enableSimulateTyping;
      saveProofToSelf = user.antiBanSettings.saveProofToSelf || false;
      enableRandomRef = user.antiBanSettings.enableRandomRef !== false;
    }
  } catch (err) {
    console.error('Error fetching user settings', err);
  }

  // Load chat to guarantee synchronization with phone history
  let chat = null;
  try {
    chat = await client.getChatById(formattedNumber);
  } catch (err) {
    console.warn(`Could not fetch chat for ${formattedNumber}:`, err.message);
  }

  if (simulateTyping && chat) {
    try {
      await chat.sendStateTyping();
      // Simulate typing for a random safe interval (1.5s to 3.5s) to look completely human
      const typingTime = Math.floor(Math.random() * 2000) + 1500;
      await new Promise(resolve => setTimeout(resolve, typingTime));
      await chat.clearState();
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

  // Append a unique random reference signature to make each media message unique and avoid WhatsApp template detection
  if (enableRandomRef) {
    const randomRef = Math.random().toString(36).substring(2, 7).toUpperCase();
    formattedText += `\n\n_Ref: #${randomRef}_`;
  }

  // Send message through chat session to ensure it appears in user's sent chat history on phone
  const sentMsg = chat 
    ? await chat.sendMessage(media, { caption: formattedText }) 
    : await client.sendMessage(formattedNumber, media, { caption: formattedText });

  if (saveProofToSelf) {
    try {
      const selfJid = client.info?.wid?._serialized;
      console.log(`[Proof Sync DEBUG] sendMedia - saveProofToSelf is true. Self JID is: ${selfJid}`);
      if (selfJid) {
        const path = require('path');
        const fileName = path.basename(filePath);
        const proofText = `*📋 Sent Media Message Proof*\n*To:* ${number}\n*Media:* ${fileName}\n*Status:* Sent Successfully\n\n${formattedText}`;
        await client.sendMessage(selfJid, proofText);
        console.log(`[Proof Sync DEBUG] sendMedia - Proof message successfully sent to self (${selfJid}).`);
      } else {
        console.warn(`[Proof Sync DEBUG] sendMedia - selfJid could not be found in client.info:`, client.info);
      }
    } catch (err) {
      console.error('[Proof Sync DEBUG] sendMedia - Failed to send proof message to self:', err);
    }
  } else {
    console.log(`[Proof Sync DEBUG] sendMedia - saveProofToSelf is false. Skipping proof to self.`);
  }

  return sentMsg;
};

const isRegisteredNumber = async (userId, number) => {
  const isReady = getStatus(userId);
  if (!isReady) throw new Error('WhatsApp client not ready for this user');
  const client = clients.get(userId.toString());
  
  let cleanedNumber = number.replace(/\D/g, '');
  if (cleanedNumber.length === 10) {
    cleanedNumber = '91' + cleanedNumber;
  }
  const formattedNumber = cleanedNumber + '@c.us';
  
  try {
    return await client.isRegisteredUser(formattedNumber);
  } catch (err) {
    console.error(`Error checking WhatsApp registration for ${number}:`, err);
    return false;
  }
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
  isRegisteredNumber,
  destroy,
  clients
};
