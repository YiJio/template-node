// runs against the in-memory database: npm test
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DB_DRIVER = 'memory';
process.env.NODE_ENV = 'test';
process.env.WECHAT_MINI_APPID = 'test-appid';
process.env.WECHAT_MINI_SECRET = 'test-secret';

// stands in for WeChat: the code "alice" signs in as openid "alice"
const realFetch = globalThis.fetch;
globalThis.fetch = (url, options) => {
	if (!String(url).startsWith('https://api.weixin.qq.com/')) return realFetch(url, options);
	const openid = new URL(url).searchParams.get('js_code');
	return Promise.resolve(Response.json({ openid, unionid: `union-${openid}`, session_key: 'unused' }));
};

const { connectDB } = await import('../db/index.js');
const { createApp } = await import('../app.js');

let server;
let base;

before(async () => {
	await connectDB();
	server = (await createApp()).listen(0);
	base = `http://localhost:${server.address().port}`;
});

after(() => server.close());

const call = async (method, path, body, headers = {}) => {
	const response = await fetch(`${base}${path}`, {
		method,
		headers: { 'content-type': 'application/json', 'x-token-transport': 'body', ...headers },
		body: body && JSON.stringify(body),
	});
	return { status: response.status, data: await response.json() };
};

const account = { email: 'test@example.com', password: 'a-long-test-password', username: 'tester' };

test('signup, CRUD, API key and refresh rotation', async () => {
	const signup = await call('POST', '/api/auth/signup', account);
	assert.equal(signup.status, 201);
	const auth = { authorization: `Bearer ${signup.data.accessToken}` };

	const created = await call('POST', '/api/items', { title: 'First' }, auth);
	assert.equal(created.status, 201);
	const path = `/api/items/${created.data.item.id}`;
	assert.equal((await call('PATCH', path, { title: 'Renamed' }, auth)).data.item.title, 'Renamed');
	assert.equal((await call('GET', '/api/items', undefined, auth)).data.items.length, 1);

	const apiKey = await call('POST', '/api/auth/api-keys', { name: 'ci' }, auth);
	assert.equal((await call('GET', path, undefined, { 'x-api-key': apiKey.data.key })).status, 200);
	assert.equal((await call('POST', '/api/auth/api-keys', { name: 'x' }, { 'x-api-key': apiKey.data.key })).status, 403);

	const { refreshToken } = signup.data;
	const rotated = await call('POST', '/api/auth/refresh', { refreshToken });
	assert.equal(rotated.status, 200);
	// replaying the old token ends every session, including the new one
	assert.equal((await call('POST', '/api/auth/refresh', { refreshToken })).status, 401);
	assert.equal((await call('POST', '/api/auth/refresh', { refreshToken: rotated.data.refreshToken })).status, 401);
});

test('rejects bad input and other people', async () => {
	assert.equal((await call('GET', '/api/items')).status, 401);
	assert.equal((await call('POST', '/api/auth/signup', { email: 'nope' })).status, 400);
	assert.equal((await call('POST', '/api/auth/signin', { email: account.email, password: 'wrong' })).status, 401);
	const signin = await call('POST', '/api/auth/signin', account);
	assert.equal(signin.status, 200);
	const other = await call('POST', '/api/auth/signup', { ...account, email: 'other@example.com', username: 'other' });
	const item = await call('POST', '/api/items', { title: 'Mine' }, { authorization: `Bearer ${signin.data.accessToken}` });
	assert.equal((await call('DELETE', `/api/items/${item.data.item.id}`, undefined, { authorization: `Bearer ${other.data.accessToken}` })).status, 404);
});

test('publishes API docs', async () => {
	const docs = await call('GET', '/api/openapi.json');
	assert.ok(docs.data.paths['/api/items/{id}'].patch);
});

test('binds WeChat to one account only, then deletes the account', async () => {
	const signin = await call('POST', '/api/auth/signin', account);
	const auth = { authorization: `Bearer ${signin.data.accessToken}` };

	assert.equal((await call('POST', '/api/auth/wechat/mini/link', { code: 'alice' }, auth)).status, 200);
	assert.deepEqual((await call('GET', '/api/auth/identities', undefined, auth)).data.providers, ['wechat']);
	// signing in with the bound WeChat opens the same account
	assert.equal((await call('POST', '/api/auth/wechat/mini', { code: 'alice' })).data.user.id, signin.data.user.id);

	// a WeChat that already has its own account cannot be bound to another
	const bob = await call('POST', '/api/auth/wechat/mini', { code: 'bob' });
	assert.equal(bob.data.user.email, null);
	assert.equal((await call('POST', '/api/auth/wechat/mini/link', { code: 'bob' }, auth)).status, 409);

	// the only way in cannot be removed until another is added
	const bobAuth = { authorization: `Bearer ${bob.data.accessToken}` };
	assert.equal((await call('DELETE', '/api/auth/identities/wechat', undefined, bobAuth)).status, 409);
	assert.equal((await call('POST', '/api/auth/password/link', { email: account.email, password: account.password }, bobAuth)).status, 409);
	assert.equal((await call('POST', '/api/auth/password/link', { email: 'bob@example.com', password: account.password }, bobAuth)).status, 200);
	assert.equal((await call('DELETE', '/api/auth/identities/wechat', undefined, bobAuth)).status, 200);

	assert.equal((await call('DELETE', '/api/auth/me', { password: 'wrong' }, auth)).status, 401);
	assert.equal((await call('DELETE', '/api/auth/me', { password: account.password }, auth)).status, 200);
	assert.equal((await call('GET', '/api/auth/me', undefined, auth)).status, 401);
	assert.notEqual((await call('POST', '/api/auth/wechat/mini', { code: 'alice' })).data.user.id, signin.data.user.id);
});
