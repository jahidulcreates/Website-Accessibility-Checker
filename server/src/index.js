import 'dotenv/config';
import { createApp } from './app.js';
import { closeBrowser, launchBrowser } from './browser.js';
import { getRules } from './ruleEngine.js';

const PORT = process.env.PORT || 3001;

await launchBrowser();
const rules = await getRules();

const server = createApp().listen(PORT, () => {
  console.log(`Listening on port ${PORT}, ${rules.length} rule(s) loaded`);
});

async function shutdown() {
  server.close();
  await closeBrowser();
  process.exit(0);
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
