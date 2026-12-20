import 'dotenv/config';
import * as schema from "../shared/schema";

import {billingPreviewDb,productionWalletDb} from './billingPreviewDb';
const isolated = billingPreviewDb(process.env);
export const isolatedBillingPreview = !!isolated;
const dbUrl = isolated?.connectionString ?? process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("[DB] DATABASE_URL is not set! Database operations will fail.");
}

let db: any;

const verifiedPool=isolated??productionWalletDb(process.env);
if (verifiedPool) {
  const {drizzle} = await import('drizzle-orm/node-postgres');
  const {default: pg} = await import('pg');
  const pool = new pg.Pool(verifiedPool);
  pool.on('error', () => console.warn('Billing database connection interrupted'));
  db = drizzle(pool, {schema});
} else if (process.env.VERCEL) {
  // In serverless (Vercel), use @neondatabase/serverless
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const { Pool } = await import("@neondatabase/serverless");
  const pool = dbUrl ? new Pool({ connectionString: dbUrl }) : null;
  db = pool ? drizzle(pool, { schema }) : null as any;
} else {
  // In local development, use standard node-postgres (pg) to connect directly
  // to Supabase (supporting direct IPv6 connections)
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pgModule = await import("pg");
  const cleanUrl = dbUrl ? dbUrl.split('?')[0] : '';
  const pool = dbUrl ? new pgModule.default.Pool({
    connectionString: cleanUrl,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 5000,
  }) : null;
  if (pool) {
    pool.on('error', (err) => console.warn('[DB Pool Warning]:', err.message));
  }
  db = pool ? drizzle(pool, { schema }) : null as any;
}

export { db };
