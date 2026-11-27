import { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues[0]?.message ?? 'Invalid input.', issues: err.issues });
  }
  if (err?.code === '23505') return res.status(409).json({ error: 'That email is already registered.' });
  console.error(err);
  res.status(err.status ?? 500).json({ error: err.message ?? 'Something went wrong.' });
};
