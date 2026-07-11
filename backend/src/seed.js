/**
 * Seed the EcoTrust database with demo accounts and data so the platform
 * is demonstrable out of the box.
 *
 * Demo accounts (password for all: EcoTrust123):
 *   admin@ecotrust.pk   - Administrator
 *   ngo@ecotrust.pk     - NGO partner (Green Roots Pakistan, approved)
 *   donor@ecotrust.pk   - Donor
 *
 * Run: npm run seed   (or automatically via SEED_ON_START=true)
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('./models/User');
const Ngo = require('./models/Ngo');
const Project = require('./models/Project');
const Plantation = require('./models/Plantation');
const Notification = require('./models/Notification');
const Donation = require('./models/Donation');
const SurvivalRecord = require('./models/SurvivalRecord');
const Setting = require('./models/Setting');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const SEED_ASSETS = path.join(__dirname, '..', 'seed-assets');

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

function copyAsset(name) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const src = path.join(SEED_ASSETS, name);
  const destName = `seed-${name}`;
  const dest = path.join(UPLOAD_DIR, destName);
  if (fs.existsSync(src)) fs.copyFileSync(src, dest);
  return { url: `/uploads/${destName}`, size: fs.existsSync(dest) ? fs.statSync(dest).size : 0 };
}

async function seed() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/ecotrust';
  await mongoose.connect(uri);
  console.log('Connected to', uri);

  if (await User.findOne({ email: 'admin@ecotrust.pk' })) {
    console.log('Seed data already present - skipping.');
    await mongoose.disconnect();
    return;
  }

  const password = await bcrypt.hash('EcoTrust123', 10);

  const admin = await User.create({
    name: 'Super Admin', email: 'admin@ecotrust.pk', password,
    role: 'admin', isVerified: true,
  });
  const ngoUser = await User.create({
    name: 'Shams', email: 'ngo@ecotrust.pk', password,
    role: 'ngo', isVerified: true,
  });
  const donor = await User.create({
    name: 'Daniyal', email: 'donor@ecotrust.pk', password,
    role: 'donor', isVerified: true,
  });
  const ngoUser2 = await User.create({
    name: 'Hifza', email: 'ngo2@ecotrust.pk', password,
    role: 'donor', isVerified: true, // becomes 'ngo' when their application is approved
  });

  const ngo = await Ngo.create({
    name: 'Green Roots Pakistan',
    location: 'Islamabad, Pakistan',
    contact: 'contact@greenroots.pk',
    mission: 'Restoring native forests across Pakistan through community-driven, verifiable plantation drives with transparent donor reporting.',
    documents: copyAsset('plantation-site-4.jpg').url, // stands in for a registration certificate
    status: 'approved',
    createdBy: ngoUser._id,
  });
  await Ngo.create({
    name: 'EcoLife Pakistan',
    location: 'Lahore, Pakistan',
    contact: 'hello@ecolife.pk',
    mission: 'Urban tree canopy expansion and air quality improvement in Punjab cities.',
    documents: copyAsset('plantation-site-4.jpg').url,
    status: 'pending',
    createdBy: ngoUser2._id,
  });

  const projects = await Project.create([
    {
      title: 'Save Dadu Reforestation Drive',
      description: 'Large-scale native tree plantation to restore flood-damaged land in Dadu district with community stewardship and seasonal survival tracking.',
      category: 'Reforestation',
      targetFunding: 500000,
      status: 'approved',
      ngoId: ngo._id,
      createdAt: daysAgo(60),
    },
    {
      title: 'Margalla Hills Urban Canopy',
      description: 'Expanding the urban tree canopy on the Margalla foothills of Islamabad to combat heat and improve air quality.',
      category: 'Urban Forestry',
      targetFunding: 250000,
      status: 'approved',
      ngoId: ngo._id,
      createdAt: daysAgo(40),
    },
    {
      title: 'Indus Delta Mangrove Restoration',
      description: 'Mangrove plantation along the Indus delta to protect coastline and capture blue carbon.',
      category: 'Mangroves',
      targetFunding: 750000,
      status: 'pending',
      ngoId: ngo._id,
      createdAt: daysAgo(5),
    },
  ]);

  // plantations: realistic AI verification numbers from the Kaggle tiles
  const site1 = copyAsset('plantation-site-1.jpg'); // ground truth ~712 trees
  const site2 = copyAsset('plantation-site-2.jpg'); // ~1425
  const site3 = copyAsset('plantation-site-3.jpg'); // ~1024

  const p1 = await Plantation.create({
    projectId: projects[0]._id, ngoId: ngo._id,
    imageUrl: site1.url, fileSize: site1.size, fileType: 'image/jpeg',
    latitude: 26.7301, longitude: 67.7772, // Dadu
    treeCount: 700, aiVerified: true, aiTreeCount: 684,
    confidenceScore: 0.87, vegetationCoverage: 0.71,
    verificationStatus: 'approved',
    aiMessage: 'Detected 684 trees. Within tolerance of reported count.',
    aliveCount: 630, survivalRate: 90,
    createdAt: daysAgo(45),
  });
  const p2 = await Plantation.create({
    projectId: projects[1]._id, ngoId: ngo._id,
    imageUrl: site2.url, fileSize: site2.size, fileType: 'image/jpeg',
    latitude: 33.7480, longitude: 73.0479, // Islamabad
    treeCount: 1400, aiVerified: true, aiTreeCount: 1356,
    confidenceScore: 0.83, vegetationCoverage: 0.66,
    verificationStatus: 'approved',
    aiMessage: 'Detected 1356 trees. Within tolerance of reported count.',
    aliveCount: 1190, survivalRate: 85,
    createdAt: daysAgo(30),
  });
  await Plantation.create({
    projectId: projects[0]._id, ngoId: ngo._id,
    imageUrl: site3.url, fileSize: site3.size, fileType: 'image/jpeg',
    latitude: 26.7440, longitude: 67.8011,
    treeCount: 1000, aiVerified: true, aiTreeCount: 987,
    confidenceScore: 0.85, vegetationCoverage: 0.69,
    verificationStatus: 'pending',
    aiMessage: 'Detected 987 trees. Within tolerance of reported count. Awaiting admin review.',
    createdAt: daysAgo(2),
  });

  await SurvivalRecord.create([
    { plantationId: p1._id, ngoId: ngo._id, aliveCount: 672, survivalRate: 96, note: 'First quarterly check', createdAt: daysAgo(35) },
    { plantationId: p1._id, ngoId: ngo._id, aliveCount: 630, survivalRate: 90, note: 'Post-summer check', createdAt: daysAgo(10) },
    { plantationId: p2._id, ngoId: ngo._id, aliveCount: 1190, survivalRate: 85, note: 'Monsoon season assessment', createdAt: daysAgo(7) },
  ]);

  await Donation.create([
    { donorId: donor._id, projectId: projects[0]._id, amount: 25000, message: 'Keep up the great work!', createdAt: daysAgo(38) },
    { donorId: donor._id, projectId: projects[1]._id, amount: 10000, message: '', createdAt: daysAgo(20) },
    { donorId: donor._id, projectId: projects[0]._id, amount: 15000, message: 'For Dadu', createdAt: daysAgo(6) },
  ]);

  await Notification.create([
    { user: admin._id, title: 'New NGO Application', message: '"EcoLife Pakistan" has applied to join EcoTrust and is awaiting review.', type: 'approval' },
    { user: admin._id, title: 'New plantation submission', message: 'NGO "Green Roots Pakistan" submitted 1000 trees for "Save Dadu Reforestation Drive" - pending your review.', type: 'approval' },
    { user: ngoUser._id, title: 'Welcome to EcoTrust', message: 'Your NGO "Green Roots Pakistan" is a verified partner. Create projects and upload field data.', type: 'success' },
    { user: donor._id, title: 'Thank you for your contribution!', message: 'Your donation of PKR 15,000 to "Save Dadu Reforestation Drive" was recorded.', type: 'success' },
  ]);

  await Setting.get();

  console.log('Seed complete.');
  console.log('  admin@ecotrust.pk / EcoTrust123');
  console.log('  ngo@ecotrust.pk   / EcoTrust123');
  console.log('  donor@ecotrust.pk / EcoTrust123');
  await mongoose.disconnect();
}

seed().catch((err) => { console.error(err); process.exit(1); });
