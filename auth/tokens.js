// one-time tokens: magic links, MFA steps, passkey challenges
// db
import { db } from '../db/index.js';
// utils
import { CryptoUtil } from '../utils/crypto.util.js';

export async function createOneTimeToken(type, data = {}, minutes = 10, value = CryptoUtil.randomToken()) {
	const expiresAt = new Date(Date.now() + minutes * 60_000);
	await db.tokens.create({ type, hash: CryptoUtil.sha256(value), expiresAt, ...data });
	return value;
}

export async function consumeOneTimeToken(type, value) {
	const token = await db.tokens.findOne({ type, hash: CryptoUtil.sha256(value) });
	// deleteById succeeds only once, so a token cannot be used twice
	if (!token || !(await db.tokens.deleteById(token.id))) return null;
	return token.expiresAt > new Date() ? token : null;
}
