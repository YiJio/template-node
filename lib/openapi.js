/*

define a route once: it is validated AND documented.

const api = createApi('/api/items', 'Items');
api.post('/', { summary: 'Create', auth: true, body: zodSchema }, protectRoute, handler);

handlers read validated input from req.valid.body / params / query.
docs are served at /api/docs.

*/

// packages
import express from 'express';
import { z } from 'zod';

const paths = {};

const toSchema = (schema) => z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });

const toParameters = (schema, location) => {
	if (!schema) return [];
	const { properties = {}, required = [] } = toSchema(schema);
	return Object.entries(properties).map(([name, value]) => ({ name, in: location, required: location === 'path' || required.includes(name), schema: value }));
};

export function createApi(prefix, tag) {
	const router = express.Router();

	const add = (method) => (path, doc, ...handlers) => {
		const url = `${prefix}${path === '/' ? '' : path}`.replace(/:(\w+)/g, '{$1}');
		paths[url] ??= {};
		paths[url][method] = {
			tags: [tag],
			summary: doc.summary,
			...(doc.auth && { security: [{ bearerAuth: [] }, { cookieAuth: [] }, { apiKeyAuth: [] }] }),
			parameters: [...toParameters(doc.params, 'path'), ...toParameters(doc.query, 'query')],
			...(doc.body && { requestBody: { required: true, content: { 'application/json': { schema: toSchema(doc.body) } } } }),
			responses: { 200: { description: 'OK' } },
		};

		const validate = (req, res, next) => {
			req.valid = {};
			for (const part of ['params', 'query', 'body']) {
				if (!doc[part]) continue;
				const result = doc[part].safeParse(req[part] ?? {});
				if (!result.success) return res.status(400).json({ error: z.prettifyError(result.error) });
				req.valid[part] = result.data;
			}
			next();
		};

		// validation runs right before the final handler, after auth and rate limits
		router[method](path, ...handlers.slice(0, -1), validate, handlers.at(-1));
	};

	return { router, get: add('get'), post: add('post'), put: add('put'), patch: add('patch'), delete: add('delete') };
}

export const getOpenApiDocument = (title) => ({
	openapi: '3.1.0',
	info: { title, version: '1.0.0' },
	components: {
		securitySchemes: {
			bearerAuth: { type: 'http', scheme: 'bearer' },
			cookieAuth: { type: 'apiKey', in: 'cookie', name: 'access_token' },
			apiKeyAuth: { type: 'apiKey', in: 'header', name: 'x-api-key' },
		},
	},
	paths,
});
