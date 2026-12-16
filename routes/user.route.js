// packages
import { z } from 'zod';
// controllers
import { getUser } from '../controllers/user.controller.js';
// lib
import { createApi } from '../lib/openapi.js';
// middleware
import { protectRoute } from '../middleware/protect-route.js';

const api = createApi('/api/user', 'Users');

api.get('/id/:uid', { summary: 'Public profile', auth: true, params: z.object({ uid: z.string() }) }, protectRoute, getUser);

export default api.router;
