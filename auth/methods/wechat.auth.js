// WeChat sign-in for Mini Programs and mobile apps: the client gets a code, the server verifies it
// packages
import { z } from 'zod';
// auth
import { linkIdentities, signInWithIdentities } from '../identities.js';
import { completeSignIn } from '../session.js';
// lib
import { WeChatApi } from '../../lib/wechat.js';
// middleware
import { protectRoute, requireSession } from '../../middleware/protect-route.js';
import { authLimiter } from '../../middleware/rate-limit.js';

const body = z.object({ code: z.string().min(1).max(512) });

const CLIENTS = [
	{ path: 'mini', label: 'Mini Program', env: ['WECHAT_MINI_APPID', 'WECHAT_MINI_SECRET'], exchange: WeChatApi.fromMiniProgram },
	{ path: 'app', label: 'mobile app', env: ['WECHAT_APP_ID', 'WECHAT_APP_SECRET'], exchange: WeChatApi.fromMobileApp },
];

const configured = () => CLIENTS.filter((client) => client.env.every((name) => process.env[name]));

export default {
	name: 'wechat',
	isEnabled: () => configured().length > 0,
	register(api) {
		for (const { path, label, exchange } of configured()) {
			api.post(`/wechat/${path}`, { summary: `Sign in from a WeChat ${label}`, body }, authLimiter, async (req, res) => {
				const identities = await exchange(req.valid.body.code);
				const user = await signInWithIdentities(identities, { email: null, emailVerified: false, displayName: 'WeChat user' });
				await completeSignIn(req, res, user);
			});

			api.post(`/wechat/${path}/link`, { summary: `Bind WeChat (${label}) to this account`, auth: true, body }, protectRoute, requireSession, authLimiter, async (req, res) => {
				await linkIdentities(req.user.id, await exchange(req.valid.body.code));
				res.json({ success: true });
			});
		}
	},
};
