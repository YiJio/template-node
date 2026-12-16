/*

every file in auth/methods named *.auth.js is loaded automatically:
export default {
	name: 'password',
	isEnabled: () => true,          // e.g. only when its env variables exist
	register(api) {},               // add routes under /api/auth
	authenticate: async (req) => {} // optional: identify a request, return userId or null
}

to remove a method, delete its file (and uninstall its package).

*/

// packages
import { readdir } from 'node:fs/promises';
// auth
import { endSession, refreshSession } from './session.js';
import { toPublicUser } from './users.js';
// lib
import { createApi } from '../lib/openapi.js';
// middleware
import { protectRoute, registerAuthenticator } from '../middleware/protect-route.js';

export async function createAuthRouter() {
	const api = createApi('/api/auth', 'Auth');

	api.get('/me', { summary: 'Current user', auth: true }, protectRoute, (req, res) => res.json({ user: toPublicUser(req.user) }));
	api.post('/refresh', { summary: 'Rotate the refresh token' }, refreshSession);
	api.post('/signout', { summary: 'End the current session' }, endSession);

	const dir = new URL('./methods/', import.meta.url);
	for (const file of (await readdir(dir)).filter((f) => f.endsWith('.auth.js')).sort()) {
		const { default: method } = await import(new URL(file, dir).href);
		if (!method.isEnabled()) continue;
		method.register(api);
		if (method.authenticate) registerAuthenticator(method.authenticate);
		console.log(`Auth method: ${method.name}`);
	}

	return api.router;
}
