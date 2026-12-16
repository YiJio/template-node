// packages
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
// config
import { env } from './config/env.js';
// auth
import { createAuthRouter } from './auth/index.js';
// lib
import { getOpenApiDocument } from './lib/openapi.js';
// middleware
import { checkOrigin } from './middleware/check-origin.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
// routes
import itemRoutes from './routes/item.route.js';
import userRoutes from './routes/user.route.js';

export async function createApp() {
	const app = express();

	// behind a host's proxy (Render, Railway, ...) so rate limits see real IPs
	if (env.isProduction) app.set('trust proxy', 1);

	app.use(helmet());
	app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
	app.use(express.json({ limit: '5mb' }));
	app.use(cookieParser());
	app.use(checkOrigin);

	app.get('/', (req, res) => res.send('Hello from the backend.'));

	app.use('/api/auth', await createAuthRouter());
	app.use('/api/items', itemRoutes);
	app.use('/api/user', userRoutes);

	// API docs are hidden in production unless you turn them on
	if (!env.isProduction || process.env.ENABLE_DOCS === 'true') {
		const document = getOpenApiDocument(env.APP_NAME);
		app.get('/api/openapi.json', (req, res) => res.json(document));
		app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(document));
	}

	app.use(notFound);
	app.use(errorHandler);

	return app;
}
