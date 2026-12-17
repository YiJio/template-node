// db
import { db } from '../db/index.js';

export const normalizeEmail = (email) => email.trim().toLowerCase();

// people who signed up with WeChat have no email until they add one
export const toPublicUser = (user) => ({
	id: user.id,
	email: user.email ?? null,
	username: user.username ?? null,
	displayName: user.displayName ?? null,
});

const deleteCredentials = async (userId) => {
	for (const name of ['sessions', 'apiKeys', 'passkeys', 'identities', 'tokens']) await db[name].deleteMany({ userId });
};

// permanently removes the person. add your own collections here
export async function deleteAccount(userId) {
	await db.items.deleteMany({ ownerId: userId });
	await deleteCredentials(userId);
	await db.users.deleteById(userId);
}

// use after a provider has PROVEN the person owns this email (magic link, Google)
export async function findOrCreateVerifiedUser(email, extra = {}) {
	const normalized = normalizeEmail(email);
	const user = await db.users.findOne({ email: normalized });
	if (!user) return db.users.create({ email: normalized, emailVerified: true, ...extra });
	if (user.emailVerified) return Object.keys(extra).length ? db.users.updateById(user.id, extra) : user;
	// the email was added without proof of ownership: drop everything that
	// could let whoever added it keep access
	await deleteCredentials(user.id);
	return db.users.updateById(user.id, { emailVerified: true, passwordHash: null, totpEnabled: false, totpSecret: null, ...extra });
}
