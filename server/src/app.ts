import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { getDatabaseMode } from './db/connection.js';
import { authRouter } from './routes/authRoutes.js';
import { intentRouter } from './routes/intentRoutes.js';
import { productsRouter } from './routes/productsRoutes.js';
import { customersRouter, ordersRouter, paymentsRouter } from './routes/commerceRoutes.js';
import { reportsRouter } from './routes/reportsRoutes.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { governanceRouter } from './routes/governanceRoutes.js';
import { integrationRouterApi } from './routes/integrationRoutes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = env.clientOrigin
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes('*')) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        const isLocal = normalized === 'http://localhost:5173' || normalized === 'http://127.0.0.1:5173';
        const isVercelPreview = env.allowVercelPreviews && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized);
        if (allowedOrigins.includes(normalized) || isLocal || isVercelPreview) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false
  });
  app.use('/api', limiter);

  app.get('/', (_req, res) => {
    res.json({
      service: 'WebIntentOS API',
      status: 'running',
      healthCheck: '/api/health'
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'WebIntentOS API',
      databaseMode: getDatabaseMode(),
      aiMode: env.geminiApiKey || env.openaiApiKey ? 'llm-structured' : 'demo-deterministic',
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/intent', intentRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/governance', governanceRouter);
  app.use('/api/integrations', integrationRouterApi);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err.message);
    res.status(500).json({ error: 'Internal server error', message: err.message });
  });

  return app;
}
