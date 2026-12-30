import path from 'path';
import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './backend/config/env.ts';
import { connectDatabase } from './backend/config/db.ts';
import { blockchainService } from './backend/blockchain/evmService.ts';
import { storeService } from './backend/services/storeService.ts';
import authRoutes from './backend/routes/authRoutes.ts';
import institutionRoutes from './backend/routes/institutionRoutes.ts';
import certificateRoutes from './backend/routes/certificateRoutes.ts';
import publicRoutes from './backend/routes/publicRoutes.ts';
import adminRoutes from './backend/routes/adminRoutes.ts';

export async function createApp() {
  await connectDatabase();
  await blockchainService.init();
  await storeService.ensurePublicShowcaseData();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers compatible with iframe preview
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginResourcePolicy: false,
    })
  );

  // Strict origin-checked CORS (never wildcard '*' on authenticated APIs)
  const allowedOrigins = new Set([
    env.appUrl,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS policy'));
      },
      credentials: false,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait before retrying.' },
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authLimiter);

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/institutions', institutionRoutes);
  app.use('/api/certificates', certificateRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/admin', adminRoutes);

  app.get('/api/health', async (_req, res) => {
    const chain = await blockchainService.checkHealth();
    res.json({ ok: true, blockchain: chain });
  });

  // Multer & API error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message?.includes('Only PDF') || err.message?.includes('File too large')) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  // Mount Vite dev middleware in development, or serve static dist in production
  if (env.nodeEnv !== 'production' && !process.env.VITEST_OR_TEST) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (env.nodeEnv === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectExecution) {
  createApp()
    .then((app) => {
      app.listen(env.port, '0.0.0.0', () => {
        console.log(`[VeriLedger] Server running on http://0.0.0.0:${env.port}`);
      });
    })
    .catch((err) => {
      console.error('[VeriLedger] Fatal startup error:', err);
      process.exit(1);
    });
}
