const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  password: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['admin', 'client'],
    default: 'client'
  },
  agencyName: {
    type: String,
    default: ''
  },
  phone: {
    type: String,
    default: ''
  },
  subscriptionStatus: {
    type: String,
    enum: ['active', 'inactive', 'suspended'],
    default: 'active'
  },
  antiBanSettings: {
    minDelay: { type: Number, default: 20 },
    maxDelay: { type: Number, default: 45 },
    enableSimulateTyping: { type: Boolean, default: true },
    enableSpintax: { type: Boolean, default: true },
    batchSize: { type: Number, default: 4 },
    batchDelay: { type: Number, default: 180 },
    saveProofToSelf: { type: Boolean, default: false },
    enableRandomRef: { type: Boolean, default: true }
  }
}, {
  timestamps: true
});

// Password hashing middleware
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Password match method
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);

module.exports = User;
