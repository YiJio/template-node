// packages
import { z } from 'zod';
// controllers
import { createItem, deleteItem, getItem, getItems, updateItem } from '../controllers/item.controller.js';
// lib
import { createApi } from '../lib/openapi.js';
// middleware
import { protectRoute } from '../middleware/protect-route.js';

const api = createApi('/api/items', 'Items');

const params = z.object({ id: z.string() });
const body = z.object({ title: z.string().min(1).max(200), description: z.string().max(5000).optional() });

api.get('/', { summary: 'List my items', auth: true }, protectRoute, getItems);
api.get('/:id', { summary: 'Get an item', auth: true, params }, protectRoute, getItem);
api.post('/', { summary: 'Create an item', auth: true, body }, protectRoute, createItem);
api.patch('/:id', { summary: 'Update an item', auth: true, params, body: body.partial() }, protectRoute, updateItem);
// same as PATCH, for WeChat Mini Programs, whose wx.request has no PATCH
api.put('/:id', { summary: 'Update an item', auth: true, params, body: body.partial() }, protectRoute, updateItem);
api.delete('/:id', { summary: 'Delete an item', auth: true, params }, protectRoute, deleteItem);

export default api.router;
