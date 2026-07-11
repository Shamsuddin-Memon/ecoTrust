const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/ecotrust';
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      await mongoose.connect(uri);
      console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
      return;
    } catch (err) {
      console.error(`MongoDB connection attempt ${attempt}/10 failed: ${err.message}`);
      if (attempt === 10) process.exit(1);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

module.exports = connectDB;
