// two-factor codes from an authenticator app
// packages
import * as OTPAuth from 'otpauth';
import { z } from 'zod';
// config
import { env } from '../../config/env.js';
// db
import { db } from '../../db/index.js';
// auth
import { issueSession } from '../session.js';
import { consumeOneTimeToken } from '../tokens.js';
// middleware
import { protectRoute, requireSession } from '../../middleware/protect-route.js';
import { authLimiter } from '../../middleware/rate-limit.js';
// utils
import { HttpError } from '../../utils/error.util.js';

const code = z.string().regex(/^\d{6}$/);

const createTotp = (user, secret) => new OTPAuth.TOTP({ issuer: env.APP_NAME, label: user.email || user.username || user.id, secret: OTPAuth.Secret.fromBase32(secret) });

// returns false for wrong codes and for codes that were already used
async function acceptCode(user, value) {
	const delta = createTotp(user, user.totpSecret).validate({ token: value, window: 1 });
	if (delta === null) return false;
	const step = Math.floor(Date.now() / 30_000) + delta;
	if (step <= Number(user.totpLastStep || 0)) return false;
	await db.users.updateById(user.id, { totpLastStep: step });
	return true;
}

export default {
	name: 'totp',
	isEnabled: () => true,
	async confirmDelete(user, { code: value }) {
		if (user.totpEnabled && !(await acceptCode(user, value || ''))) throw new HttpError(401, 'Enter a current two-factor code.');
	},
	register(api) {
		api.post('/totp/setup', { summary: 'Start two-factor setup', auth: true }, protectRoute, requireSession, async (req, res) => {
			if (req.user.totpEnabled) throw new HttpError(409, 'Two-factor is already enabled.');
			const secret = new OTPAuth.Secret().base32;
			await db.users.updateById(req.user.id, { totpSecret: secret });
			res.json({ secret, uri: createTotp(req.user, secret).toString() });
		});

		api.post('/totp/enable', { summary: 'Confirm two-factor setup', auth: true, body: z.object({ code }) }, protectRoute, requireSession, authLimiter, async (req, res) => {
			if (!req.user.totpSecret || !(await acceptCode(req.user, req.valid.body.code))) throw new HttpError(400, 'Invalid code.');
			await db.users.updateById(req.user.id, { totpEnabled: true });
			res.json({ success: true });
		});

		api.post('/totp/verify', { summary: 'Finish sign-in with a code', body: z.object({ mfaToken: z.string(), code }) }, authLimiter, async (req, res) => {
			// the mfa token is single use: a wrong code means signing in again
			const found = await consumeOneTimeToken('mfa', req.valid.body.mfaToken);
			const user = found ? await db.users.findById(found.userId) : null;
			if (!user || !(await acceptCode(user, req.valid.body.code))) throw new HttpError(401, 'Invalid code.');
			await issueSession(req, res, user);
		});
	},
};
