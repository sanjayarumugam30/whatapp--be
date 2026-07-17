const mongoose = require('mongoose');

const clientSchema = mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  leadBy: {
    type: String,
    required: true
  },
  whatsappNumber: {
    type: String,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Compound unique index so a user cannot have duplicate WhatsApp numbers,
// but different users can have the same WhatsApp number.
clientSchema.index({ user: 1, whatsappNumber: 1 }, { unique: true });

const Client = mongoose.model('Client', clientSchema);

module.exports = Client;

