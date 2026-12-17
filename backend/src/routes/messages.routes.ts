import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, wrap } from '../middleware/auth';

const r = Router();
r.use(requireAuth);

// Conversation list: one row per counterpart with the latest message.
r.get('/conversations', wrap(async (req, res) => {
  const rows = await query(
    `WITH contacts AS (
       SELECT CASE WHEN tenant_id = $1 THEN landlord_id ELSE tenant_id END AS user_id
         FROM tenancies
        WHERE (tenant_id = $1 OR landlord_id = $1) AND status = 'active'
       UNION
       SELECT CASE WHEN sender_id = $1 THEN receiver_id ELSE sender_id END
         FROM messages WHERE sender_id = $1 OR receiver_id = $1
     )
     SELECT u.id AS user_id, u.full_name AS name, latest.body AS last_message, latest.created_at
       FROM contacts c JOIN users u ON u.id = c.user_id
       LEFT JOIN LATERAL (
         SELECT body, created_at FROM messages
          WHERE (sender_id = $1 AND receiver_id = u.id) OR (sender_id = u.id AND receiver_id = $1)
          ORDER BY created_at DESC LIMIT 1
       ) latest ON true
      ORDER BY latest.created_at DESC NULLS LAST, u.full_name`,
    [req.user!.id],
  );
  res.json(rows);
}));

r.get('/:userId', wrap(async (req, res) => {
  const rows = await query(
    `SELECT id, sender_id = $1 AS mine, body, created_at FROM messages
      WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1)
      ORDER BY created_at`,
    [req.user!.id, req.params.userId],
  );
  res.json(rows);
}));

r.post('/', wrap(async (req, res) => {
  const d = z.object({ to: z.string().uuid(), body: z.string().min(1).max(2000) }).parse(req.body);
  const [m] = await query(
    'INSERT INTO messages (sender_id, receiver_id, body) VALUES ($1,$2,$3) RETURNING id, body, created_at',
    [req.user!.id, d.to, d.body],
  );
  res.status(201).json({ ...m, mine: true });
}));

export default r;
