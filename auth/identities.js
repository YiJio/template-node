/*

one person can sign in many ways. each outside account (Google, WeChat) is an
"identity" bound to ONE user. password, magic link and passkeys already point at
the user directly.

rules:
* signing in with a known identity opens the account it is bound to
* binding happens only while signed in, and never moves an identity that belongs
  to someone else: sign out and sign in with it instead

*/

// db
import { db } from '../db/index.js';
// utils
import { HttpError } from '../utils/error.util.js';

// "wechat-mini", "wechat-app" and "wechat-union" are all "wechat" to the person
export const toFamily = (provider) => provider.split('-')[0];

const findAll = async (identities) => Promise.all(identities.map((identity) => db.identities.findOne(identity)));

// checks every identity before saving any of them
export async function linkIdentities(userId, identities) {
	const found = await findAll(identities);
	if (found.some((row) => row && row.userId !== userId)) {
		throw new HttpError(409, 'This account is already linked to another user. Sign out and sign in with it instead.');
	}
	const owned = await db.identities.find({ userId });
	for (const [i, identity] of identities.entries()) {
		if (found[i]) continue;
		if (owned.some((row) => row.provider === identity.provider)) throw new HttpError(409, 'A different account of this kind is already linked. Unlink it first.');
		await db.identities.create({ userId, ...identity });
	}
}

export async function findUserByIdentities(identities) {
	const match = (await findAll(identities)).find(Boolean);
	return match ? db.users.findById(match.userId) : null;
}

// sign in with whichever identity is known, or create a new account
export async function signInWithIdentities(identities, newUser) {
	const existing = await findUserByIdentities(identities);
	const user = existing ?? (await db.users.create(newUser));
	// remember any identity we had not seen yet (e.g. the same person's second WeChat app)
	for (const identity of identities) {
		if (!(await db.identities.findOne(identity))) await db.identities.create({ userId: user.id, ...identity });
	}
	return user;
}

export async function listIdentities(userId) {
	return [...new Set((await db.identities.find({ userId })).map((row) => toFamily(row.provider)))];
}

export async function unlinkIdentity(user, family) {
	const owned = await db.identities.find({ userId: user.id });
	const removing = owned.filter((row) => toFamily(row.provider) === family);
	if (!removing.length) throw new HttpError(404, 'That account is not linked.');
	const hasOtherWay = owned.length > removing.length || user.passwordHash || user.emailVerified || (await db.passkeys.findOne({ userId: user.id }));
	if (!hasOtherWay) throw new HttpError(409, 'Add another way to sign in before removing this one.');
	for (const row of removing) await db.identities.deleteById(row.id);
}
