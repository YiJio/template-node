// CSRF protection: cookie-based writes must come from our own frontend
// config
import { env } from '../config/env.js';
// utils
import { HttpError } from '../utils/error.util.js';

const SAFE = ['GET', 'HEAD', 'OPTIONS'];

export const checkOrigin = (req, res, next) => {
	const origin = req.get('origin');
	const usesCookies = Boolean(req.cookies?.access_token || req.cookies?.refresh_token);
	const allowed = [new URL(env.CLIENT_URL).origin, `${req.protocol}://${req.get('host')}`];
	if (!SAFE.includes(req.method) && usesCookies && origin && !allowed.includes(origin)) {
		throw new HttpError(403, 'Origin not allowed.');
	}
	next();
};
