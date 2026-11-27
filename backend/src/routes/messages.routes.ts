import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, wrap } from '../middleware/auth';

const r = Router();
r.use(requireAuth);

// Conversation list: one row per counterpart with the latest message.
r.get('/conversations', wrap(async (req, res) => {
  const rows = await query(
    `SELECT DISTINCT ON (other.id)
            other.id AS user_id, other.full_name AS name, m.body AS last_message, m.created_at
       FROM messages m
       JOIN users other ON other.id = CASE WHEN m.sender_id = $1 THEN m.receiver_id ELSE m.sender_id END
      WHERE m.sender_id = $1 OR m.receiver_id = $1
      ORDER BY other.id, m.created_at DESC`,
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
