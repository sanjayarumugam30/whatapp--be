const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

const loginAdmin = async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email });

    if (user && (await user.matchPassword(password))) {
      res.json({
        _id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        token: generateToken(user._id),
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createInitialAdmin = async (req, res) => {
  try {
    const adminExists = await User.findOne({ email: 'admin@admin.com' });
    if (adminExists) {
      return res.status(400).json({ message: 'Admin already exists' });
    }
    const user = await User.create({
      username: 'admin',
      email: 'admin@admin.com',
      password: 'password123',
      role: 'admin'
    });
    res.status(201).json({ message: 'Default admin created', email: user.email });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { loginAdmin, createInitialAdmin };
