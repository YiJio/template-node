// in-memory driver: zero setup, data is lost on restart (development and tests only)
// packages
import { randomUUID } from 'node:crypto';
// config
import { env } from '../../config/env.js';

const matches = (row, filter) => Object.entries(filter).every(([key, value]) => (row[key] ?? null) === value);

export async function connect() {
	if (env.isProduction) throw new Error('The memory driver cannot be used in production.');
}

export async function disconnect() {}

export function createRepository() {
	const rows = new Map();
	const all = (filter = {}) => [...rows.values()].filter((row) => matches(row, filter)).map((row) => ({ ...row }));

	return {
		async create(data) {
			const row = { ...data, id: randomUUID(), createdAt: new Date() };
			rows.set(row.id, row);
			return { ...row };
		},
		async findById(id) { return rows.has(id) ? { ...rows.get(id) } : null; },
		async findOne(filter) { return all(filter)[0] ?? null; },
		async find(filter) { return all(filter); },
		async updateById(id, patch, where = {}) {
			const row = rows.get(id);
			if (!row || !matches(row, where)) return null;
			Object.assign(row, patch);
			return { ...row };
		},
		async deleteById(id) { return rows.delete(id); },
		async deleteMany(filter) {
			const found = all(filter);
			found.forEach((row) => rows.delete(row.id));
			return found.length;
		},
	};
}
