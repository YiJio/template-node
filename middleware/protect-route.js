// auth
import { verifyAccessToken } from '../auth/session.js';
// db
import { db } from '../db/index.js';
// utils
import { HttpError } from '../utils/error.util.js';

// auth methods add their own ways of identifying a request (e.g. API keys)
const authenticators = [];
export const registerAuthenticator = (fn) => authenticators.push(fn);

export const protectRoute = async (req, res, next) => {
	const bearer = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
	const token = bearer || req.cookies?.access_token;

	let userId = token ? await verifyAccessToken(token) : null;
	req.authType = userId ? 'session' : null;

	for (const authenticate of authenticators) {
		if (userId) break;
		userId = await authenticate(req);
		if (userId) req.authType = 'other';
	}

	const user = userId ? await db.users.findById(userId) : null;
	if (!user) throw new HttpError(401, 'Unauthorized.');
	req.user = user;
	next();
};

// for account security settings: a signed-in person, not an API key
export const requireSession = (req, res, next) => {
	if (req.authType !== 'session') throw new HttpError(403, 'Sign in to do this.');
	next();
};
