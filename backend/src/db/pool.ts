import { Pool, QueryResultRow } from 'pg';
import { config } from '../config';

export const pool = new Pool({ connectionString: config.databaseUrl });
// An idle connection can be closed by the database (restart, network blip). Without this
// handler Node treats it as an unhandled error and the whole API exits.
pool.on('error', (err) => console.error('[db] idle client error:', err.message));

export async function query<T extends QueryResultRow = any>(text: string, params: unknown[] = []) {
  const res = await pool.query<T>(text, params);
  return res.rows;
}
