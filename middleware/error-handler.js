export const notFound = (req, res) => res.status(404).json({ error: 'Not found.' });

// Express 5 sends errors thrown in async handlers here, so no try/catch needed
export const errorHandler = (error, req, res, next) => {
	const status = error.status || error.statusCode || 500;
	if (status >= 500) console.error(error);
	res.status(status).json({ error: status >= 500 ? 'Internal server error.' : error.message });
};
