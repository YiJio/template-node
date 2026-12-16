// packages
import { rateLimit } from 'express-rate-limit';

// slows down password and code guessing
export const authLimiter = rateLimit({
	windowMs: 15 * 60_000,
	limit: 30,
	standardHeaders: 'draft-8',
	legacyHeaders: false,
	message: { error: 'Too many attempts. Try again later.' },
});
