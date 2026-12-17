// passkeys (WebAuthn): fingerprint / face / security key
// use @simplewebauthn/browser on the frontend
// packages
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import { z } from 'zod';
// config
import { env } from '../../config/env.js';
// db
import { db } from '../../db/index.js';
// auth
import { issueSession } from '../session.js';
import { consumeOneTimeToken, createOneTimeToken } from '../tokens.js';
// middleware
import { protectRoute, requireSession } from '../../middleware/protect-route.js';
import { authLimiter } from '../../middleware/rate-limit.js';
// utils
import { HttpError } from '../../utils/error.util.js';

const rpID = new URL(env.CLIENT_URL).hostname;
const origin = new URL(env.CLIENT_URL).origin;

// the rest of the WebAuthn response is validated by the library
const response = z.looseObject({ id: z.string(), response: z.looseObject({ clientDataJSON: z.string() }) });

const readChallenge = (body) => {
	try {
		return String(JSON.parse(Buffer.from(body.response.clientDataJSON, 'base64url').toString()).challenge);
	} catch {
		throw new HttpError(400, 'Invalid passkey response.');
	}
};

export default {
	name: 'passkey',
	isEnabled: () => true,
	register(api) {
		api.post('/passkey/register/options', { summary: 'Start adding a passkey', auth: true }, protectRoute, requireSession, async (req, res) => {
			const existing = await db.passkeys.find({ userId: req.user.id });
			const options = await generateRegistrationOptions({
				rpName: env.APP_NAME,
				rpID,
				userName: req.user.email || req.user.username || req.user.id,
				excludeCredentials: existing.map((p) => ({ id: p.credentialId })),
				authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
			});
			await createOneTimeToken('passkey-register', { userId: req.user.id }, 5, options.challenge);
			res.json(options);
		});

		api.post('/passkey/register/verify', { summary: 'Save a new passkey', auth: true, body: response }, protectRoute, requireSession, async (req, res) => {
			const body = req.valid.body;
			const challenge = readChallenge(body);
			const found = await consumeOneTimeToken('passkey-register', challenge);
			if (!found || found.userId !== req.user.id) throw new HttpError(400, 'Registration expired.');
			const result = await verifyRegistrationResponse({ response: body, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID })
				.catch(() => { throw new HttpError(400, 'Passkey could not be verified.'); });
			if (!result.verified) throw new HttpError(400, 'Passkey could not be verified.');
			const { credential } = result.registrationInfo;
			await db.passkeys.create({ userId: req.user.id, credentialId: credential.id, publicKey: Buffer.from(credential.publicKey).toString('base64'), counter: credential.counter });
			res.status(201).json({ success: true });
		});

		api.post('/passkey/signin/options', { summary: 'Start passkey sign-in' }, authLimiter, async (req, res) => {
			const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
			await createOneTimeToken('passkey-signin', {}, 5, options.challenge);
			res.json(options);
		});

		api.post('/passkey/signin/verify', { summary: 'Finish passkey sign-in', body: response }, authLimiter, async (req, res) => {
			const body = req.valid.body;
			const challenge = readChallenge(body);
			const passkey = await db.passkeys.findOne({ credentialId: body.id });
			if (!(await consumeOneTimeToken('passkey-signin', challenge)) || !passkey) throw new HttpError(401, 'Passkey sign-in failed.');
			const result = await verifyAuthenticationResponse({
				response: body,
				expectedChallenge: challenge,
				expectedOrigin: origin,
				expectedRPID: rpID,
				credential: { id: passkey.credentialId, publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64')), counter: Number(passkey.counter) },
			}).catch(() => { throw new HttpError(401, 'Passkey sign-in failed.'); });
			if (!result.verified) throw new HttpError(401, 'Passkey sign-in failed.');
			await db.passkeys.updateById(passkey.id, { counter: result.authenticationInfo.newCounter });
			// a verified passkey is already multi-factor, so no TOTP step
			await issueSession(req, res, await db.users.findById(passkey.userId));
		});
	},
};
