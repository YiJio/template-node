// "Sign in with Google": the frontend gets an ID token, the server verifies it
// packages
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
// auth
import { completeSignIn } from '../session.js';
import { findOrCreateVerifiedUser } from '../users.js';
// middleware
import { authLimiter } from '../../middleware/rate-limit.js';
// utils
import { HttpError } from '../../utils/error.util.js';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export default {
	name: 'google',
	isEnabled: () => Boolean(process.env.GOOGLE_CLIENT_ID),
	register(api) {
		api.post('/google', { summary: 'Sign in with a Google ID token', body: z.object({ idToken: z.string() }) }, authLimiter, async (req, res) => {
			const { payload } = await jwtVerify(req.valid.body.idToken, googleKeys, {
				issuer: ['https://accounts.google.com', 'accounts.google.com'],
				audience: process.env.GOOGLE_CLIENT_ID,
			}).catch(() => { throw new HttpError(401, 'Invalid Google token.'); });
			if (!payload.email_verified) throw new HttpError(401, 'Google email is not verified.');
			const user = await findOrCreateVerifiedUser(payload.email, { googleId: payload.sub });
			await completeSignIn(req, res, user);
		});
	},
};
