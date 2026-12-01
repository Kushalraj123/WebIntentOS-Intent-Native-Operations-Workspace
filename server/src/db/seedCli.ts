import { connectDatabase, disconnectDatabase } from './connection.js';
import { seedDatabase } from './seedData.js';

async function main() {
  const db = await connectDatabase();
  console.log(`[Seed] Connected to ${db.mode} (${db.uri})`);
  const res = await seedDatabase({ forceReset: true });
  console.log('[Seed] Completed:', res.counts);
  await disconnectDatabase();
}

main().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
