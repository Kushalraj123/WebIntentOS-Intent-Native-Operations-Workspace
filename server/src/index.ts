import { env } from './config/env.js';
import { connectDatabase } from './db/connection.js';
import { seedDatabase } from './db/seedData.js';
import { createApp } from './app.js';

async function bootstrap() {
  const db = await connectDatabase();
  console.log(`[WebIntentOS] Database connected (${db.mode})`);

  const seeded = await seedDatabase({ forceReset: false });
  if (seeded.seeded) {
    console.log('[WebIntentOS] Seeded fresh operational dataset:', seeded.counts);
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[WebIntentOS] API Server listening on http://127.0.0.1:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[WebIntentOS] Fatal startup error:', err);
  process.exit(1);
});
