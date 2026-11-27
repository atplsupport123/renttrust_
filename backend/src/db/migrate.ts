import fs from 'fs';
import path from 'path';
import { pool } from './pool';

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Schema applied.');
  await pool.end();
})().catch((e) => { console.error(e); process.exit(1); });
