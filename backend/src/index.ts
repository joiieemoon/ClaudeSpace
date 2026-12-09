import { createApp } from './app.js';
import { env } from './config/env.js';
import { sessionService } from './services/sessionService.js';

const app = createApp();
const WATCHDOG_INTERVAL_MS = 60 * 1000;
const STARTUP_GRACE_MS = 3 * 60 * 1000;

app.listen(env.PORT, () => {
  console.log(`[backend] listening on http://localhost:${env.PORT}`);

  const startedAt = Date.now();
  setInterval(() => {
    if (Date.now() - startedAt < STARTUP_GRACE_MS) {
      return;
    }
    void sessionService.checkStaleSessions().catch((err) => {
      console.error('[SessionWatchdogError]', err);
    });
  }, WATCHDOG_INTERVAL_MS);
});
