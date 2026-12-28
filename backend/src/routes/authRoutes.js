const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Ngo = require('../models/Ngo');
const { protect, signToken } = require('../middleware/auth');
const { sendMail } = require('../utils/mailer');
const { logAction } = require('../middleware/audit');

const router = express.Router();
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
// University demo default: accounts are usable immediately. Set
// AUTO_VERIFY=false to require clicking the emailed verification link.
const AUTO_VERIFY = (process.env.AUTO_VERIFY || 'true') === 'true';

async function userPayload(user) {
  const ngo = await Ngo.findOne({ createdBy: user._id }).select('status name');
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    isVerified: user.isVerified,
    createdAt: user.createdAt,
    ngoStatus: ngo ? ngo.status : null,
    ngoName: ngo ? ngo.name : null,
  };
}

// UC01: Sign up
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(409).json({ message: 'An account with this email already exists. Please sign in instead.' });
    }
    const hashed = await bcrypt.hash(password, 10);
    const verifyToken = crypto.randomBytes(24).toString('hex');
    const user = await User.create({
      name, email, password: hashed,
      isVerified: AUTO_VERIFY,
      verifyToken: AUTO_VERIFY ? undefined : verifyToken,
    });
    let emailPreviewUrl = null;
    if (!AUTO_VERIFY) {
      const sent = await sendMail(email, 'Verify your EcoTrust account',
        `Welcome to EcoTrust! Verify your account: ${CLIENT_URL}/verify/${verifyToken}`);
      emailPreviewUrl = sent.previewUrl;
    }
    req.user = user;
    await logAction(req, 'REGISTER', `New account ${email}`);
    res.status(201).json({
      message: AUTO_VERIFY
        ? 'Account created successfully. You can now sign in.'
        : 'Account created. Please check your email to verify your account.',
      emailPreviewUrl, // Ethereal preview link during the demo (null in production)
    });
  } catch (err) { next(err); }
});

// email verification (UC01 step 6)
router.get('/verify/:token', async (req, res, next) => {
  try {
    const user = await User.findOne({ verifyToken: req.params.token });
    if (!user) return res.status(400).json({ message: 'Invalid or already used verification link' });
    user.isVerified = true;
    user.verifyToken = undefined;
    await user.save();
    res.json({ message: 'Email verified. You can now sign in.' });
  } catch (err) { next(err); }
});

// UC02: Sign in
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const attemptedEmail = (email || '').trim().toLowerCase().slice(0, 255);
    const user = await User.findOne({ email: attemptedEmail });
    if (!user || !user.password || !(await bcrypt.compare(password || '', user.password))) {
      await logAction(
        req,
        'LOGIN_FAILED',
        `Failed login attempt${attemptedEmail ? ` for ${attemptedEmail}` : ''}`,
        { user: user ? user._id : undefined, userEmail: attemptedEmail || 'anonymous', role: user ? user.role : 'guest' }
      );
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (!user.isActive) {
      await logAction(
        req,
        'LOGIN_BLOCKED',
        'Blocked account attempted to sign in',
        { user: user._id, userEmail: user.email, role: user.role }
      );
      return res.status(403).json({ message: 'This account has been blocked by an administrator' });
    }
    if (!user.isVerified) {
      return res.status(403).json({ message: 'Please verify your email before signing in' });
    }
    user.lastLoginAt = new Date();
    await user.save();
    req.user = user;
    await logAction(req, 'LOGIN', `Signed in as ${user.role}`);
    res.json({ token: signToken(user), user: await userPayload(user) });
  } catch (err) { next(err); }
});

// UC03: Sign in with Google (expects a Google Identity Services ID token)
router.post('/google', async (req, res, next) => {
  try {
    const { credential } = req.body;
    if (!credential) return res.status(400).json({ message: 'Missing Google credential' });
    const resp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!resp.ok) return res.status(401).json({ message: 'Google credential verification failed' });
    const info = await resp.json();
    if (process.env.GOOGLE_CLIENT_ID && info.aud !== process.env.GOOGLE_CLIENT_ID) {
      return res.status(401).json({ message: 'Google credential was issued for a different app' });
    }
    let user = await User.findOne({ $or: [{ googleId: info.sub }, { email: info.email }] });
    if (!user) {
      user = await User.create({
        name: info.name || info.email.split('@')[0],
        email: info.email,
        googleId: info.sub,
        avatar: info.picture || '',
        isVerified: true, // Google accounts are pre-verified
        lastLoginAt: new Date(),
      });
    } else {
      if (!user.isActive) {
        await logAction(
          req,
          'LOGIN_BLOCKED',
          'Blocked account attempted Google sign-in',
          { user: user._id, userEmail: user.email, role: user.role }
        );
        return res.status(403).json({ message: 'This account has been blocked by an administrator' });
      }
      if (!user.googleId) {
        user.googleId = info.sub;
        if (!user.avatar) user.avatar = info.picture || '';
        user.isVerified = true;
      }
      user.lastLoginAt = new Date();
      await user.save();
    }
    req.user = user;
    await logAction(req, 'LOGIN_GOOGLE', 'Signed in with Google');
    res.json({ token: signToken(user), user: await userPayload(user) });
  } catch (err) { next(err); }
});

// UC04: Recover password
router.post('/forgot-password', async (req, res, next) => {
  try {
    const user = await User.findOne({ email: (req.body.email || '').toLowerCase() });
    if (!user) {
      return res.status(404).json({ message: 'No account exists for this email address' });
    }
    user.resetToken = crypto.randomBytes(24).toString('hex');
    user.resetTokenExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();
    const sent = await sendMail(user.email, 'Reset your EcoTrust password',
      `Reset your password (valid 1 hour): ${CLIENT_URL}/reset-password/${user.resetToken}`);
    res.json({
      message: 'Password reset link sent. Check your email.',
      // exposed for the university demo so the flow can be completed offline
      demoResetToken: user.resetToken,
      emailPreviewUrl: sent.previewUrl, // Ethereal preview link (null in production)
    });
  } catch (err) { next(err); }
});

router.post('/reset-password/:token', async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    const user = await User.findOne({
      resetToken: req.params.token,
      resetTokenExpires: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({ message: 'Reset link is invalid or has expired. Request a new one.' });
    }
    user.password = await bcrypt.hash(password, 10);
    user.resetToken = undefined;
    user.resetTokenExpires = undefined;
    await user.save();
    req.user = user;
    await logAction(req, 'PASSWORD_RESET', 'Password reset via emailed link');
    res.json({ message: 'Password updated. You can now sign in.' });
  } catch (err) { next(err); }
});

// current session
router.get('/me', protect, async (req, res) => {
  res.json({ user: await userPayload(req.user) });
});

// profile update (Fig 5.8)
router.put('/me', protect, async (req, res, next) => {
  try {
    const { name, email } = req.body;
    if (email && email.toLowerCase() !== req.user.email) {
      const taken = await User.findOne({ email: email.toLowerCase() });
      if (taken) return res.status(409).json({ message: 'That email is already in use' });
      req.user.email = email;
    }
    if (name) req.user.name = name;
    await req.user.save();
    await logAction(req, 'PROFILE_UPDATE', 'Updated profile details');
    res.json({ user: await userPayload(req.user), message: 'Profile updated' });
  } catch (err) { next(err); }
});

module.exports = router;
