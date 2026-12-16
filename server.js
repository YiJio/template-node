// config
import { env } from './config/env.js';
// db
import { connectDB } from './db/index.js';
// app
import { createApp } from './app.js';

await connectDB();
const app = await createApp();

app.listen(env.PORT, () => {
	console.log(`Server is running on port: ${env.PORT}`);
});
