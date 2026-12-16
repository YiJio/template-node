// sample CRUD: rename "item" to your resource
// db
import { db } from '../db/index.js';
// utils
import { HttpError } from '../utils/error.util.js';

// people can only reach their own records
const findOwned = async (req) => {
	const item = await db.items.findById(req.valid.params.id);
	if (!item || item.ownerId !== req.user.id) throw new HttpError(404, 'Item not found.');
	return item;
};

export const getItems = async (req, res) => {
	res.json({ items: await db.items.find({ ownerId: req.user.id }) });
};

export const getItem = async (req, res) => {
	res.json({ item: await findOwned(req) });
};

export const createItem = async (req, res) => {
	const item = await db.items.create({ description: '', ...req.valid.body, ownerId: req.user.id });
	res.status(201).json({ item });
};

export const updateItem = async (req, res) => {
	const found = await findOwned(req);
	const patch = req.valid.body;
	const item = Object.keys(patch).length ? await db.items.updateById(found.id, patch) : found;
	res.json({ item });
};

export const deleteItem = async (req, res) => {
	const item = await findOwned(req);
	await db.items.deleteById(item.id);
	res.json({ success: true });
};
