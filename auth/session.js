// short-lived access token (JWT) + rotating refresh token (stored hashed)
// packages
import { SignJWT, jwtVerify } from 'jose';
import { timingSafeEqual } from 'node:crypto';
// config
import { env } from '../config/env.js';
// db
import { db } from '../db/index.js';
// auth
import { createOneTimeToken } from './tokens.js';
import { toPublicUser } from './users.js';
// utils
import { CryptoUtil } from '../utils/crypto.util.js';
import { HttpError } from '../utils/error.util.js';

const ACCESS_MINUTES = 15;
const REFRESH_DAYS = 30;
const key = new TextEncoder().encode(env.JWT_SECRET);

const cookieOptions = (path, maxAge) => ({
	httpOnly: true,
	secure: env.isProduction || env.COOKIE_SAMESITE === 'none',
	sameSite: env.COOKIE_SAMESITE,
	path,
	maxAge,
});

// clients without cookies (mobile apps, mini programs) send `x-token-transport: body`
const wantsBody = (req) => req.get('x-token-transport') === 'body';

export async function verifyAccessToken(token) {
	try {
		const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], audience: 'access' });
		return payload.sub;
	} catch {
		return null;
	}
}

export async function issueSession(req, res, user) {
	const secret = CryptoUtil.randomToken();
	const session = await db.sessions.create({
		userId: user.id,
		tokenHash: CryptoUtil.sha256(secret),
		revoked: false,
		expiresAt: new Date(Date.now() + REFRESH_DAYS * 86_400_000),
	});
	const accessToken = await new SignJWT()
		.setProtectedHeader({ alg: 'HS256' })
		.setSubject(user.id)
		.setAudience('access')
		.setIssuedAt()
		.setExpirationTime(`${ACCESS_MINUTES}m`)
		.sign(key);
	const refreshToken = `${session.id}.${secret}`;

	if (wantsBody(req)) return res.json({ user: toPublicUser(user), accessToken, refreshToken });

	res.cookie('access_token', accessToken, cookieOptions('/', ACCESS_MINUTES * 60_000));
	res.cookie('refresh_token', refreshToken, cookieOptions('/api/auth', REFRESH_DAYS * 86_400_000));
	return res.json({ user: toPublicUser(user) });
}

// every primary sign-in ends here so two-factor cannot be skipped
export async function completeSignIn(req, res, user) {
	if (!user.totpEnabled) return issueSession(req, res, user);
	const mfaToken = await createOneTimeToken('mfa', { userId: user.id }, 5);
	return res.json({ mfaRequired: true, mfaToken });
}

async function readRefreshToken(req) {
	const raw = req.cookies?.refresh_token || req.body?.refreshToken;
	if (typeof raw !== 'string') return null;
	const [id, secret] = raw.split('.');
	const session = id && secret ? await db.sessions.findById(id) : null;
	if (!session) return null;
	const valid = timingSafeEqual(Buffer.from(session.tokenHash), Buffer.from(CryptoUtil.sha256(secret)));
	return valid ? session : null;
}

export async function refreshSession(req, res) {
	const session = await readRefreshToken(req);
	if (!session || session.expiresAt < new Date()) throw new HttpError(401, 'Session expired.');
	const rotated = await db.sessions.updateById(session.id, { revoked: true }, { revoked: false });
	if (!rotated) {
		// an already-used refresh token was replayed: end every session for this user
		await db.sessions.deleteMany({ userId: session.userId });
		throw new HttpError(401, 'Session expired.');
	}
	const user = await db.users.findById(session.userId);
	if (!user) throw new HttpError(401, 'Session expired.');
	return issueSession(req, res, user);
}

export async function endSession(req, res) {
	const session = await readRefreshToken(req);
	if (session) await db.sessions.deleteById(session.id);
	res.clearCookie('access_token', cookieOptions('/'));
	res.clearCookie('refresh_token', cookieOptions('/api/auth'));
	res.json({ success: true });
}
