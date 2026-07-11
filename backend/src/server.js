require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

// behind the nginx reverse proxy (Docker) so req.ip reflects the real client
app.set('trust proxy', true);

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));

// Uploaded evidence (plantation photos, NGO documents) served statically
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'ecotrust-backend' }));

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
