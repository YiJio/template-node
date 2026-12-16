// db
import { db } from '../db/index.js';

export const normalizeEmail = (email) => email.trim().toLowerCase();

export const toPublicUser = (user) => ({
	id: user.id,
	email: user.email,
	username: user.username ?? null,
	displayName: user.displayName ?? null,
});

// use after a provider has PROVEN the person owns this email (magic link, Google)
export async function findOrCreateVerifiedUser(email, extra = {}) {
	const normalized = normalizeEmail(email);
	const user = await db.users.findOne({ email: normalized });
	if (!user) return db.users.create({ email: normalized, emailVerified: true, ...extra });
	if (user.emailVerified) return db.users.updateById(user.id, { emailVerified: true, ...extra });
	// the account was created without proof of ownership: drop everything that
	// could let whoever signed up first keep access
	await db.sessions.deleteMany({ userId: user.id });
	await db.apiKeys.deleteMany({ userId: user.id });
	await db.passkeys.deleteMany({ userId: user.id });
	return db.users.updateById(user.id, { emailVerified: true, passwordHash: null, totpEnabled: false, totpSecret: null, ...extra });
}
