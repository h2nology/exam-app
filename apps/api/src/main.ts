import { createApp } from './app.ts';
import { connectDatabase } from './infra/database.ts';
import { createLogger } from './infra/logger.ts';
import { startServer } from './server.ts';
import { parseSettings } from './settings.ts';

const logger = createLogger();
const { env, port, version, ...settings } = parseSettings(process.env);
const database = connectDatabase(settings.database, (err) => {
  logger.warn({ err }, 'idle database connection lost');
});
const server = startServer(createApp({ logger, version }), {
  port,
  onListen: () => {
    logger.info({ port, env, version }, 'started');
  },
});

async function stop(signal: string): Promise<void> {
  logger.info({ signal }, 'stopping');
  await server.stop();
  await database.close();
  logger.info('stopped');
}

// ECS 停止任务时先发送 SIGTERM
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => void stop(signal));
}
