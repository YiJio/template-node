// packages
import mysql from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

let pool;

const BOOLEANS = ['emailVerified', 'totpEnabled', 'revoked'];

export async function connect() {
	if (!process.env.MYSQL_URL) throw new Error('MYSQL_URL is not set.');
	pool = mysql.createPool({ uri: process.env.MYSQL_URL, timezone: 'Z' });
	const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
	for (const statement of schema.split(';').map((s) => s.trim()).filter(Boolean)) {
		await pool.query(statement);
	}
}

export async function disconnect() {
	await pool?.end();
}

// column names come from our own code, never from request input; still checked
const column = (name) => {
	if (!/^[A-Za-z]+$/.test(name)) throw new Error(`Invalid column: ${name}`);
	return `\`${name}\``;
};

const where = (filter) => {
	const parts = [];
	const values = [];
	for (const [key, value] of Object.entries(filter)) {
		if (value === null) parts.push(`${column(key)} IS NULL`);
		else { parts.push(`${column(key)} = ?`); values.push(value); }
	}
	return { sql: parts.length ? ` WHERE ${parts.join(' AND ')}` : '', values };
};

const toRecord = (row) => {
	for (const key of BOOLEANS) if (key in row) row[key] = Boolean(row[key]);
	return row;
};

export function createRepository(name) {
	const table = `\`${name}\``;

	const find = async (filter = {}) => {
		const { sql, values } = where(filter);
		const [rows] = await pool.query(`SELECT * FROM ${table}${sql}`, values);
		return rows.map(toRecord);
	};

	const findById = async (id) => (await find({ id }))[0] ?? null;

	return {
		find,
		findById,
		async findOne(filter) { return (await find(filter))[0] ?? null; },
		async create(data) {
			const id = randomUUID();
			await pool.query(`INSERT INTO ${table} SET ?`, [{ ...data, id }]);
			return findById(id);
		},
		async updateById(id, patch, extra = {}) {
			const keys = Object.keys(patch);
			const clause = where({ ...extra, id });
			const [result] = await pool.query(
				`UPDATE ${table} SET ${keys.map((k) => `${column(k)} = ?`).join(', ')}${clause.sql}`,
				[...keys.map((k) => patch[k]), ...clause.values],
			);
			return result.affectedRows ? findById(id) : null;
		},
		async deleteById(id) {
			const [result] = await pool.query(`DELETE FROM ${table} WHERE id = ?`, [id]);
			return result.affectedRows === 1;
		},
		async deleteMany(filter) {
			const { sql, values } = where(filter);
			const [result] = await pool.query(`DELETE FROM ${table}${sql}`, values);
			return result.affectedRows;
		},
	};
}
