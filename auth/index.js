/*

every file in auth/methods named *.auth.js is loaded automatically:
export default {
	name: 'password',
	isEnabled: () => true,          // e.g. only when its env variables exist
	register(api) {},               // add routes under /api/auth
	authenticate: async (req) => {} // optional: identify a request, return userId or null
	confirmDelete: async (user, body) => {} // optional: throw to block account deletion
}

to remove a method, delete its file (and uninstall its package).

*/

// packages
import { readdir } from 'node:fs/promises';
import { z } from 'zod';
// auth
import { listIdentities, unlinkIdentity } from './identities.js';
import { endSession, refreshSession } from './session.js';
import { deleteAccount, toPublicUser } from './users.js';
// lib
import { createApi } from '../lib/openapi.js';
// middleware
import { protectRoute, registerAuthenticator, requireSession } from '../middleware/protect-route.js';
import { authLimiter } from '../middleware/rate-limit.js';

export async function createAuthRouter() {
	const api = createApi('/api/auth', 'Auth');

	api.get('/me', { summary: 'Current user', auth: true }, protectRoute, (req, res) => res.json({ user: toPublicUser(req.user) }));
	api.post('/refresh', { summary: 'Rotate the refresh token' }, refreshSession);
	api.post('/signout', { summary: 'End the current session' }, endSession);

	api.get('/identities', { summary: 'Linked outside accounts', auth: true }, protectRoute, requireSession, async (req, res) => res.json({ providers: await listIdentities(req.user.id) }));
	api.delete('/identities/:provider', { summary: 'Unlink an outside account', auth: true, params: z.object({ provider: z.enum(['google', 'wechat']) }) }, protectRoute, requireSession, async (req, res) => {
		await unlinkIdentity(req.user, req.valid.params.provider);
		res.json({ success: true });
	});

	// required by the app stores. methods can demand proof through confirmDelete()
	const confirmations = [];
	const deleteBody = z.object({ password: z.string().max(128).optional(), code: z.string().max(10).optional() });
	api.delete('/me', { summary: 'Permanently delete the account', auth: true, body: deleteBody }, protectRoute, requireSession, authLimiter, async (req, res) => {
		for (const confirm of confirmations) await confirm(req.user, req.valid.body);
		await deleteAccount(req.user.id);
		await endSession(req, res);
	});

	const dir = new URL('./methods/', import.meta.url);
	for (const file of (await readdir(dir)).filter((f) => f.endsWith('.auth.js')).sort()) {
		const { default: method } = await import(new URL(file, dir).href);
		if (!method.isEnabled()) continue;
		method.register(api);
		if (method.authenticate) registerAuthenticator(method.authenticate);
		if (method.confirmDelete) confirmations.push(method.confirmDelete);
		console.log(`Auth method: ${method.name}`);
	}

	return api.router;
}
