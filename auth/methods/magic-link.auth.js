// passwordless sign-in link sent by email
// packages
import { z } from 'zod';
// config
import { env } from '../../config/env.js';
// auth
import { completeSignIn } from '../session.js';
import { consumeOneTimeToken, createOneTimeToken } from '../tokens.js';
import { findOrCreateVerifiedUser, normalizeEmail } from '../users.js';
// lib
import { sendMail } from '../../lib/mailer.js';
// middleware
import { authLimiter } from '../../middleware/rate-limit.js';
// utils
import { HttpError } from '../../utils/error.util.js';

export default {
	name: 'magic-link',
	isEnabled: () => true,
	register(api) {
		api.post('/magic-link', { summary: 'Email a sign-in link', body: z.object({ email: z.email() }) }, authLimiter, async (req, res) => {
			const email = normalizeEmail(req.valid.body.email);
			const token = await createOneTimeToken('magic-link', { email }, 15);
			// the frontend page at this URL should POST the token to /magic-link/verify
			await sendMail({ to: email, subject: `Sign in to ${env.APP_NAME}`, text: `${env.CLIENT_URL}/auth/verify?token=${token}` });
			res.json({ success: true });
		});

		api.post('/magic-link/verify', { summary: 'Sign in with an emailed token', body: z.object({ token: z.string() }) }, authLimiter, async (req, res) => {
			const found = await consumeOneTimeToken('magic-link', req.valid.body.token);
			if (!found) throw new HttpError(401, 'This link is invalid or expired.');
			await completeSignIn(req, res, await findOrCreateVerifiedUser(found.email));
		});
	},
};
