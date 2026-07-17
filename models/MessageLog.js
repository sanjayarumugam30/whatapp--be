const mongoose = require('mongoose');

const messageLogSchema = mongoose.Schema({
  client: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client',
    required: true
  },
  report: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Poster',
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    type: String,
    enum: ['sent', 'failed', 'pending', 'scheduled'],
    default: 'pending'
  },
  errorMsg: {
    type: String
  },
  scheduledFor: {
    type: Date
  },
  sentAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

const MessageLog = mongoose.model('MessageLog', messageLogSchema);

module.exports = MessageLog;
