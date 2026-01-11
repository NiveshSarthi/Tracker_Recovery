import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import entityRoutes from './routes/entities.js';
import functionRoutes from './routes/functions.js';
// Database Connection
import { MongoMemoryServer } from 'mongodb-memory-server';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: true, // Allow all origins (for local dev)
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-mock-user-email']
}));
app.use(express.json({ limit: '50mb' }));

const connectDB = async () => {
  let mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sarthi_task_tracker';

  try {
    // Try connecting to local/provided URI first
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    console.log(`Connected to MongoDB at ${mongoUri}`);
  } catch (err) {
    console.error(`MongoDB connection failed: ${err.message}`);
    console.error('Strict Remote DB Policy: Not falling back to In-Memory Database.');
    // Optional: process.exit(1) if we want to kill the server, but logging error is safer for now so we can see the logs.
  }
};
connectDB();

// Routes
app.use('/auth', authRoutes);
app.use('/rest/v1', entityRoutes); // Emulate Base44 entity API
app.use('/functions/v1', functionRoutes); // Emulate Base44 function API

// Debug Route: Dump complete database
app.get('/debug/db-dump', async (req, res) => {
  try {
    const collections = mongoose.connection.collections;
    const dump = {};

    for (const key in collections) {
      const collectionName = collections[key].collectionName;
      const model = Object.values(mongoose.models).find(m => m.collection.collectionName === collectionName);
      if (model) {
        dump[collectionName] = await model.find({});
      }
    }

    res.json({
      timestamp: new Date(),
      database_type: 'in-memory-mongodb',
      collections: dump
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
