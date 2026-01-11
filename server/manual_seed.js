import mongoose from 'mongoose';
import { seedData } from './seeds/rbac_seed.js';

// Connection String (Hardcoded to match server.js)
const mongoUri = 'mongodb://task-tracker-dev:BIh2wpRoyRFxrUD3pBK83gd31BUI1LDgq0ChnbqHV60bnE0r0tRD3uEWY4SXnMR7@72.61.248.175:5434/?directConnection=true';

const run = async () => {
    try {
        console.log('Connecting to Remote DB...');
        await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
        console.log('Connected. Running Seed...');
        await seedData();
        console.log('Seed Complete.');
        process.exit(0);
    } catch (err) {
        console.error('Seed Failed:', err);
        process.exit(1);
    }
};

run();
