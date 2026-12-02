import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const app = createApp(config);

const server = app.listen(config.PORT, () => {
  console.warn(`api listening on :${config.PORT}`);
});

function shutdown(signal: string): void {
  console.warn(`${signal} received, closing server`);
  server.close(() => {
    process.exit(0);
  });
}
process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  shutdown('SIGINT');
});
