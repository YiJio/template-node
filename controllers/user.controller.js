// db
import { db } from '../db/index.js';
// utils
import { HttpError } from '../utils/error.util.js';

// public profile only: never return email or auth fields for other people
export const getUser = async (req, res) => {
	const user = await db.users.findById(req.valid.params.uid);
	if (!user) throw new HttpError(404, 'User not found.');
	res.json({ user: { id: user.id, username: user.username, displayName: user.displayName } });
};
