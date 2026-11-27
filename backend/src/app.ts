import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config';
import api from './routes';
import { errorHandler } from './middleware/error';

export const app = express();
app.use(helmet());
app.use(cors({ origin: config.corsOrigin.split(',') }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
app.use('/api', api);
app.use((_req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(errorHandler);
