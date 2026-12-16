// "Sign in with Google": the frontend gets an ID token, the server verifies it
// packages
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
// auth
import { findUserByIdentities, linkIdentities } from '../identities.js';
import { completeSignIn } from '../session.js';
import { findOrCreateVerifiedUser } from '../users.js';
// middleware
import { protectRoute, requireSession } from '../../middleware/protect-route.js';
import { authLimiter } from '../../middleware/rate-limit.js';
// utils
import { HttpError } from '../../utils/error.util.js';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

const verifyGoogle = async (idToken) => {
	const { payload } = await jwtVerify(idToken, googleKeys, {
		issuer: ['https://accounts.google.com', 'accounts.google.com'],
		audience: process.env.GOOGLE_CLIENT_ID,
	}).catch(() => { throw new HttpError(401, 'Invalid Google token.'); });
	if (!payload.email_verified) throw new HttpError(401, 'Google email is not verified.');
	return { email: payload.email, identities: [{ provider: 'google', providerId: payload.sub }] };
};

const body = z.object({ idToken: z.string() });

export default {
	name: 'google',
	isEnabled: () => Boolean(process.env.GOOGLE_CLIENT_ID),
	register(api) {
		api.post('/google', { summary: 'Sign in with a Google ID token', body }, authLimiter, async (req, res) => {
			const { email, identities } = await verifyGoogle(req.valid.body.idToken);
			let user = await findUserByIdentities(identities);
			if (!user) {
				user = await findOrCreateVerifiedUser(email);
				await linkIdentities(user.id, identities);
			}
			await completeSignIn(req, res, user);
		});

		api.post('/google/link', { summary: 'Bind Google to this account', auth: true, body }, protectRoute, requireSession, authLimiter, async (req, res) => {
			const { identities } = await verifyGoogle(req.valid.body.idToken);
			await linkIdentities(req.user.id, identities);
			res.json({ success: true });
		});
	},
};
