import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/webintentos',
  useInMemoryDbFallback: (process.env.USE_IN_MEMORY_DB_FALLBACK || 'true') === 'true',
  jwtSecret: process.env.JWT_SECRET || 'webintentos-dev-secret-key-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  aiProvider: process.env.AI_PROVIDER || 'auto',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'gemini-2.5-flash',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  reportsDir: path.resolve(process.cwd(), process.env.REPORTS_DIR || './generated_reports')
};
