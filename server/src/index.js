import 'dotenv/config';
import { createApp } from './app.js';
import { closeBrowser, launchBrowser } from './browser.js';
import { getRules } from './ruleEngine.js';

// "npm start" in the project root passes --production. It is set here instead
// of NODE_ENV=production in the script, which doesn't work on Windows.
// Nothing reads NODE_ENV before this line runs.
if (process.argv.includes('--production')) process.env.NODE_ENV = 'production';

// Render sets PORT, locally it comes from .env or defaults to 3001
const PORT = process.env.PORT || 3001;

await launchBrowser();
const rules = await getRules();

const server = createApp().listen(PORT, () => {
  const mode = process.env.NODE_ENV === 'production' ? 'production' : 'development';
  console.log(`Listening on port ${PORT} (${mode}), ${rules.length} rule(s) loaded`);
});

async function shutdown() {
  server.close();
  await closeBrowser();
  process.exit(0);
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
