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

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.clientOrigin === '*' ? true : [env.clientOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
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

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err.message);
    res.status(500).json({ error: 'Internal server error', message: err.message });
  });

  return app;
}
