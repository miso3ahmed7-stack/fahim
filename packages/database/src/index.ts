import path from 'node:path';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { users } from './schema.ts';

export * from './schema.ts';
export type Db = NodePgDatabase;
export interface Database {
  db: Db;
  isUp(): Promise<boolean>;
  close(): Promise<void>;
}

/** The only user until accounts are added. */
export const LOCAL_USER = '00000000-0000-4000-8000-000000000001';
const MIGRATIONS = path.join(import.meta.dirname, '..', 'migrations');

export function connect(options: pg.PoolConfig, onError: (error: Error) => void): Database {
  const pool = new pg.Pool({ ...options, max: 10, connectionTimeoutMillis: 3000 });
  pool.on('error', onError); // an idle connection can drop; without a listener that would stop the server
  return {
    db: drizzle(pool, { casing: 'snake_case' }),
    async isUp() {
      try {
        await pool.query('select 1');
        return true;
      } catch (error) {
        onError(error as Error);
        return false;
      }
    },
    close: () => pool.end(),
  };
}

/** Brings the tables up to date. Each change is a file in `migrations`, and runs once. */
export async function prepare({ db }: Database, migrationsFolder = MIGRATIONS) {
  await migrate(db, { migrationsFolder });
  await db.insert(users).values({ id: LOCAL_USER }).onConflictDoNothing();
}
