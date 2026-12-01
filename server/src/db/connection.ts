import fs from 'fs';
import mongoose from 'mongoose';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from '../config/env.js';

let memoryServer: MongoMemoryServer | null = null;
let activeDbMode: 'external-mongodb' | 'in-memory-mongodb' = 'external-mongodb';

export function detectSystemMongodBinary(): string | undefined {
  const candidates = [
    process.env.MONGOMS_SYSTEM_BINARY,
    'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
    'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe'
  ].filter(Boolean) as string[];
  return candidates.find((p) => fs.existsSync(p));
}

export async function connectDatabase(customUri?: string): Promise<{ mode: 'external-mongodb' | 'in-memory-mongodb'; uri: string }> {
  const targetUri = customUri || env.mongodbUri;

  if (mongoose.connection.readyState === 1) {
    return { mode: activeDbMode, uri: targetUri };
  }

  const isAtlasOrProd = targetUri.startsWith('mongodb+srv://') || env.nodeEnv === 'production';
  const timeoutMs = isAtlasOrProd ? 10000 : 2500;

  try {
    await mongoose.connect(targetUri, { serverSelectionTimeoutMS: timeoutMs });
    activeDbMode = 'external-mongodb';
    return { mode: activeDbMode, uri: targetUri };
  } catch (err) {
    if (!env.useInMemoryDbFallback && !customUri) {
      throw err;
    }
    const { MongoMemoryServer: MemServer } = await import('mongodb-memory-server');
    const systemBinary = detectSystemMongodBinary();
    memoryServer = await MemServer.create(
      systemBinary ? { binary: { systemBinary } } : undefined
    );
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    activeDbMode = 'in-memory-mongodb';
    return { mode: activeDbMode, uri: memUri };
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function getDatabaseMode(): 'external-mongodb' | 'in-memory-mongodb' {
  return activeDbMode;
}
