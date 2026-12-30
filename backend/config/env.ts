import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// Keep session signing secret strictly in process.env with a cryptographically random runtime fallback
const runtimeJwtSecret = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  jwtSecret: runtimeJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  mongoUri: process.env.MONGODB_URI?.trim() || '',
  adminPasscode: process.env.ADMIN_PASSCODE?.trim() || '',
  ipfsGatewayUrl: process.env.IPFS_GATEWAY_URL?.trim() || '',
  ipfsPinataJwt: process.env.IPFS_PINATA_JWT?.trim() || '',
};
