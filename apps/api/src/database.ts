import pg from 'pg';

export interface Database {
  isUp(): Promise<boolean>;
  close(): Promise<void>;
}

export function connect(options: pg.PoolConfig, onError: (error: Error) => void): Database {
  const pool = new pg.Pool({ ...options, max: 10, connectionTimeoutMillis: 3000 });
  pool.on('error', onError); // an idle connection can drop; without a listener that would stop the server
  return {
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
