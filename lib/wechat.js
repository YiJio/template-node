// exchanges a one-time login code for the person's WeChat ids
// utils
import { HttpError } from '../utils/error.util.js';

const API = 'https://api.weixin.qq.com/sns';

const request = async (path, params) => {
	const response = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(10_000) });
	const data = await response.json();
	if (!data.openid) {
		console.error('WeChat login failed:', data.errcode, data.errmsg);
		throw new HttpError(401, 'WeChat sign-in failed.');
	}
	return data;
};

// unionid is shared by all your WeChat apps, when they are bound on open.weixin.qq.com
const toIdentities = (provider, { openid, unionid }) => [
	{ provider, providerId: openid },
	...(unionid ? [{ provider: 'wechat-union', providerId: unionid }] : []),
];

export const WeChatApi = {
	// code from wx.login() / Taro.login(). the session_key is deliberately not kept
	async fromMiniProgram(code) {
		const data = await request('/jscode2session', { appid: process.env.WECHAT_MINI_APPID, secret: process.env.WECHAT_MINI_SECRET, js_code: code, grant_type: 'authorization_code' });
		return toIdentities('wechat-mini', data);
	},
	// code from the WeChat SDK in an iOS / Android app
	async fromMobileApp(code) {
		const data = await request('/oauth2/access_token', { appid: process.env.WECHAT_APP_ID, secret: process.env.WECHAT_APP_SECRET, code, grant_type: 'authorization_code' });
		return toIdentities('wechat-app', data);
	},
}
