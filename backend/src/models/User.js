const mongoose = require('mongoose');

// users collection - report Table 5.1
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, maxlength: 255 },
    password: { type: String, maxlength: 255 }, // hashed; absent for Google-only accounts
    role: { type: String, enum: ['donor', 'ngo', 'admin'], default: 'donor' },
    googleId: { type: String, default: null },
    avatar: { type: String, default: '' },
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }, // admin can block accounts (UC05)
    verifyToken: String,
    resetToken: String,
    resetTokenExpires: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
