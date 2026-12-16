/*

every driver folder exports:
* connect(), disconnect()
* createRepository(collectionName) => {
	create(data), findById(id), findOne(filter), find(filter),
	updateById(id, patch, where), deleteById(id), deleteMany(filter)
}

records always come back as plain objects with a string `id`.
delete a driver folder (and uninstall its package) if you don't need it.

*/

// config
import { env } from '../config/env.js';

const COLLECTIONS = ['users', 'sessions', 'tokens', 'apiKeys', 'passkeys', 'items', 'identities'];

export const db = {};

let driver;

export async function connectDB() {
	driver = await import(`./${env.DB_DRIVER}/index.js`);
	await driver.connect();
	for (const name of COLLECTIONS) db[name] = driver.createRepository(name);
	console.log(`Database driver: ${env.DB_DRIVER}`);
}

export async function disconnectDB() {
	await driver?.disconnect();
}
