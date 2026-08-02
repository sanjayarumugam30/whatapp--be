require('dotenv').config();
const path = require('path');

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./config/db');

// Connect to MongoDB
connectDB();

// Temporary Failed Message Log logger hook
(async () => {
  const fs = require('fs');
  const path = require('path');
  const brainDir = 'C:\\Users\\sanjay\\.gemini\\antigravity\\brain\\c8178b03-62f6-4757-aa77-ab640bba6ac5';
  const logFile = path.join(brainDir, 'failed_msg_logs.txt');
  
  const mongoose = require('mongoose');
  mongoose.connection.once('open', async () => {
    try {
      const MessageLog = require('./models/MessageLog');
      const logs = await MessageLog.find({ status: 'failed' }).sort({ createdAt: -1 }).limit(30);
      fs.writeFileSync(logFile, JSON.stringify(logs, null, 2));
      console.log(`Logged ${logs.length} failed message logs to ${logFile}`);
    } catch (err) {
      fs.writeFileSync(logFile, `Error: ${err.message}\n`);
    }
  });
})();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Save OCR result endpoint
app.post('/api/save-ocr', (req, res) => {
  try {
    const { filename, text } = req.body;
    const fs = require('fs');
    const path = require('path');
    const brainDir = 'C:\\Users\\sanjay\\.gemini\\antigravity\\brain\\c8178b03-62f6-4757-aa77-ab640bba6ac5';
    fs.writeFileSync(path.join(brainDir, `ocr_${filename}.txt`), text);
    console.log(`Saved OCR for ${filename}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Make io accessible to routers
app.set('io', io);

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/clients', require('./routes/clientRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/posters', require('./routes/posterRoutes'));
app.use('/api/whatsapp', require('./routes/whatsappRoutes'));
app.use('/api/users', require('./routes/userRoutes'));

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('A user connected via socket');
  
  socket.on('join', (userId) => {
    if (userId) {
      socket.join(userId);
      console.log(`Socket joined room for user ${userId}`);
      
      const whatsappService = require('./services/whatsappService');
      const qrCode = whatsappService.getQrCode(userId);
      if (qrCode) {
        socket.emit('qr', qrCode);
      }
      if (whatsappService.getStatus(userId)) {
        socket.emit('ready', { status: 'connected' });
      }
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected');
  });
});

// Initialize WhatsApp Client service for all users and apply optimized settings migration
const whatsappService = require('./services/whatsappService');
const User = require('./models/User');

(async () => {
  try {
    const result = await User.updateMany(
      {},
      { 
        $set: { 
          'antiBanSettings.minDelay': 20, 
          'antiBanSettings.maxDelay': 45, 
          'antiBanSettings.batchSize': 4, 
          'antiBanSettings.batchDelay': 180,
          'antiBanSettings.enableRandomRef': true
        } 
      }
    );
    if (result.modifiedCount > 0) {
      console.log(`Successfully migrated ${result.modifiedCount} user accounts to ultra-safe anti-ban settings.`);
    }
  } catch (err) {
    console.error('Error running anti-ban migration:', err);
  }

  try {
    const users = await User.find({});
    users.forEach(user => {
      whatsappService.initialize(user._id, io);
    });
  } catch (err) {
    console.error('Failed to load users for whatsapp init', err);
  }
})();

// Start cron service for scheduled messages
const cronService = require('./services/cronService');
cronService.startCron();

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
