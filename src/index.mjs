import { getDb, cleanExpiredSessions } from './db.mjs';
import { getConfig } from './env.mjs';
import { startWebServer, handleWebRequest } from './server.mjs';
import { startBot } from './bot.mjs';

export default handleWebRequest;

if (!process.env.VERCEL) {
  const cfg = getConfig();
  await getDb();
  await cleanExpiredSessions();

  const httpServer = startWebServer();
  let discordClient = null;

  try {
    discordClient = await startBot();
  } catch (err) {
    console.error(`[${cfg.appName} Bot] Failed to start:`, err?.message || err);
  }

  function shutdown() {
    console.log(`\n[${cfg.appName}] Shutting down...`);
    httpServer.close(() => {
      if (discordClient) {
        discordClient.destroy().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
