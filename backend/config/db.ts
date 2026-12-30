import mongoose from 'mongoose';
import { env } from './env.ts';

let mongoConnected = false;

export async function connectDatabase(): Promise<{ mode: 'mongodb' | 'local-store'; uriConfigured: boolean }> {
  if (!env.mongoUri) {
    mongoConnected = false;
    console.log('[Database] MONGODB_URI not set. Using local schema-validated store for development.');
    return { mode: 'local-store', uriConfigured: false };
  }

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 4000,
    });
    mongoConnected = true;
    console.log('[Database] Connected to MongoDB via Mongoose.');
    return { mode: 'mongodb', uriConfigured: true };
  } catch (err) {
    mongoConnected = false;
    console.warn(
      '[Database] Could not connect to MONGODB_URI, falling back to local development store:',
      (err as Error).message
    );
    return { mode: 'local-store', uriConfigured: true };
  }
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}
