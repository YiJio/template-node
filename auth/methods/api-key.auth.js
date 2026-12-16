// API keys for scripts and server-to-server calls: send `x-api-key`
// packages
import { z } from 'zod';
// db
import { db } from '../../db/index.js';
// middleware
import { protectRoute, requireSession } from '../../middleware/protect-route.js';
// utils
import { CryptoUtil } from '../../utils/crypto.util.js';
import { HttpError } from '../../utils/error.util.js';

export default {
	name: 'api-key',
	isEnabled: () => true,
	async authenticate(req) {
		const value = req.get('x-api-key');
		if (!value) return null;
		const found = await db.apiKeys.findOne({ hash: CryptoUtil.sha256(value) });
		return found?.userId ?? null;
	},
	register(api) {
		api.post('/api-keys', { summary: 'Create an API key (shown once)', auth: true, body: z.object({ name: z.string().min(1).max(64) }) }, protectRoute, requireSession, async (req, res) => {
			const key = `sk_${CryptoUtil.randomToken()}`;
			const created = await db.apiKeys.create({ userId: req.user.id, name: req.valid.body.name, hash: CryptoUtil.sha256(key) });
			res.status(201).json({ id: created.id, name: created.name, key });
		});

		api.delete('/api-keys/:id', { summary: 'Revoke an API key', auth: true, params: z.object({ id: z.string() }) }, protectRoute, requireSession, async (req, res) => {
			const found = await db.apiKeys.findById(req.valid.params.id);
			if (!found || found.userId !== req.user.id) throw new HttpError(404, 'API key not found.');
			await db.apiKeys.deleteById(found.id);
			res.json({ success: true });
		});
	},
};
