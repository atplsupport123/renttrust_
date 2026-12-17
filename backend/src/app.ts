import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { config } from './config';
import api from './routes';
import { errorHandler } from './middleware/error';

export const app = express();
app.use(helmet());
app.use(cors({ origin: config.corsOrigin.split(',') }));
// Webhooks need the exact raw bytes to check their signatures, so parse them before express.json.
app.use(['/api/payments/razorpay/webhook', '/api/kyc/webhook'], express.raw({ type: () => true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
app.use('/api', api);
if (config.nodeEnv === 'production') {
  const webRoot = path.resolve(process.cwd(), 'frontend/dist');
  app.use(express.static(webRoot, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(webRoot, 'index.html'), (error) => error && next(error));
  });
}
app.use((_req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(errorHandler);
