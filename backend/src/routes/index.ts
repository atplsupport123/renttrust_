import { Router } from 'express';
import auth from './auth.routes';
import landlord from './landlord.routes';
import tenant from './tenant.routes';
import owner from './owner.routes';
import messages from './messages.routes';

const api = Router();
api.get('/health', (_req, res) => res.json({ ok: true }));
api.use('/auth', auth);
api.use('/landlord', landlord);
api.use('/tenant', tenant);
api.use('/owner', owner);
api.use('/messages', messages);
export default api;
