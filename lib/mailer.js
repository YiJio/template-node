// plug in your email provider here (Resend, SES, SMTP, ...)
// config
import { env } from '../config/env.js';

export async function sendMail({ to, subject, text }) {
	if (env.isProduction) throw new Error('No email provider configured in lib/mailer.js');
	console.log(`[mail] to=${to} subject="${subject}"\n${text}`);
}
