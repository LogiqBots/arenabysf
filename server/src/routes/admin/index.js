// /api/admin — every route needs an admin; most also need the default password changed first.
import express from 'express';
import { requireAdmin, requirePasswordChanged } from '../../middleware/core.js';
import dashboard from './dashboard.js';
import products from './products.js';
import orders from './orders.js';
import requests from './requests.js';
import { categories, reviews, coupons, users, messages, subscribers } from './content.js';
import { media, importer, settingsRouter } from './media.js';
import leads from './leads.js';

const r = express.Router();
r.use(requireAdmin);
r.use((req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
r.use('/settings', settingsRouter);              // the password form must work while the default password is in use
r.use(requirePasswordChanged);
r.use('/', dashboard);
r.use('/products', products);
r.use('/orders', orders);
r.use('/custom-requests', requests);
r.use('/categories', categories);
r.use('/reviews', reviews);
r.use('/coupons', coupons);
r.use('/users', users);
r.use('/messages', messages);
r.use('/subscribers', subscribers);
r.use('/media', media);
r.use('/import', importer);
r.use('/leads', leads);

export default r;
