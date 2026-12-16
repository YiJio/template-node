// headless browser. delete this file and `npm uninstall puppeteer` if unused
// packages
import puppeteer from 'puppeteer';

// only pass URLs you trust: visiting user-supplied URLs exposes your network
export async function getPageTitle(url) {
	const browser = await puppeteer.launch();
	try {
		const page = await browser.newPage();
		await page.goto(url, { waitUntil: 'domcontentloaded' });
		return await page.title();
	} finally {
		await browser.close();
	}
}
