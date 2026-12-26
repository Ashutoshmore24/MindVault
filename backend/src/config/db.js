import mongoose from 'mongoose';
import User from '../models/User.js';

const ensureSparseAuthIndexes = async () => {
  try {
    const indexes = await User.collection.indexes();
    const legacyGoogleIndex = indexes.find(
      (idx) => idx.name === 'googleId_1' && !idx.sparse
    );
    if (legacyGoogleIndex) {
      await User.collection.dropIndex('googleId_1');
      console.log('Dropped legacy non-sparse googleId_1 index.');
    }
    await User.syncIndexes();

    // Ensure pre-existing accounts created before email verification aren't locked out
    await User.updateMany(
      { isEmailVerified: { $exists: false } },
      { $set: { isEmailVerified: true, emailVerifiedAt: new Date() } }
    );
  } catch (error) {
    // Collection may not exist yet on a fresh database
    if (error.codeName !== 'NamespaceNotFound') {
      console.warn('Could not sync user auth indexes:', error.message);
    }
  }
};

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URL);
    console.log('MongoDB connected successfully', conn.connection.host);
    await ensureSparseAuthIndexes();
  } catch (error) {
    console.error('Error connecting to MongoDB:', error);
    process.exit(1);
  }
};

export default connectDB;
