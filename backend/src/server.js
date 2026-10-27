require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();
const STARTED_AT = new Date();

// behind the nginx reverse proxy (Docker) so req.ip reflects the real client
app.set('trust proxy', true);

app.use(cors());
app.use(express.json({ limit: '2mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

// Uploaded evidence (plantation photos/videos, NGO documents) served statically
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), { maxAge: '1h' }));

// Liveness / readiness probe (used by Docker healthchecks and the admin System Health panel)
app.get('/api/health', (req, res) => {
  const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const db = dbStates[mongoose.connection.readyState] || 'unknown';
  res.status(db === 'connected' ? 200 : 503).json({
    status: db === 'connected' ? 'ok' : 'degraded',
    service: 'ecotrust-backend',
    version: '1.1.0',
    database: db,
    uptimeSec: Math.round(process.uptime()),
    startedAt: STARTED_AT,
  });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/ngos', require('./routes/ngoRoutes'));
app.use('/api/projects', require('./routes/projectRoutes'));
app.use('/api/plantations', require('./routes/plantationRoutes'));
app.use('/api/donations', require('./routes/donationRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/stats', require('./routes/statsRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => console.log(`EcoTrust API listening on port ${PORT}`));
});

module.exports = app;
