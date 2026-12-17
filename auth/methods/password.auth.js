// email + password, hashed with argon2id
// packages
import argon2 from 'argon2';
import { z } from 'zod';
// db
import { db } from '../../db/index.js';
// auth
import { completeSignIn, issueSession } from '../session.js';
import { normalizeEmail, toPublicUser } from '../users.js';
// middleware
import { protectRoute, requireSession } from '../../middleware/protect-route.js';
import { authLimiter } from '../../middleware/rate-limit.js';
// utils
import { HttpError } from '../../utils/error.util.js';

const signupBody = z.object({
	email: z.email(),
	password: z.string().min(12).max(128),
	username: z.string().regex(/^[a-zA-Z0-9._-]{3,32}$/),
});

const signinBody = z.object({ email: z.email(), password: z.string().min(1).max(128) });

// verified against when the email is unknown, so timing does not reveal accounts
const dummyHash = await argon2.hash('not-a-real-password');

export default {
	name: 'password',
	isEnabled: () => true,
	async confirmDelete(user, { password }) {
		if (user.passwordHash && !(await argon2.verify(user.passwordHash, password || ''))) throw new HttpError(401, 'Wrong password.');
	},
	register(api) {
		// adds email + password to an account made with WeChat or Google
		api.post('/password/link', { summary: 'Add a password to this account', auth: true, body: signupBody.pick({ email: true, password: true }) }, protectRoute, requireSession, authLimiter, async (req, res) => {
			const email = normalizeEmail(req.valid.body.email);
			if (req.user.passwordHash) throw new HttpError(409, 'This account already has a password.');
			if (req.user.email && req.user.email !== email) throw new HttpError(400, 'Use the email already on this account.');
			const other = await db.users.findOne({ email });
			if (other && other.id !== req.user.id) throw new HttpError(409, 'Email already in use by another account.');
			const user = await db.users.updateById(req.user.id, { email, passwordHash: await argon2.hash(req.valid.body.password) });
			res.json({ user: toPublicUser(user) });
		});

		api.post('/signup', { summary: 'Create an account', body: signupBody }, authLimiter, async (req, res) => {
			const { password, username } = req.valid.body;
			const email = normalizeEmail(req.valid.body.email);
			if (await db.users.findOne({ email })) throw new HttpError(409, 'Email already in use.');
			if (await db.users.findOne({ username })) throw new HttpError(409, 'Username already taken.');
			const passwordHash = await argon2.hash(password);
			const user = await db.users.create({ email, username, displayName: username, passwordHash, emailVerified: false });
			await issueSession(req, res.status(201), user);
		});

		api.post('/signin', { summary: 'Sign in with a password', body: signinBody }, authLimiter, async (req, res) => {
			const user = await db.users.findOne({ email: normalizeEmail(req.valid.body.email) });
			const ok = await argon2.verify(user?.passwordHash || dummyHash, req.valid.body.password);
			if (!user?.passwordHash || !ok) throw new HttpError(401, 'Invalid email or password.');
			await completeSignIn(req, res, user);
		});
	},
};
