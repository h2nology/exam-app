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

let stopping = false;
async function stop(signal: string): Promise<void> {
  // 停止期间再次收到信号（例如连按 Ctrl+C）时立即退出
  if (stopping) process.exit(1);
  stopping = true;
  logger.info({ signal }, 'stopping');
  // 关闭数据库连接要等查询结束，卡住时在 ECS 强制结束（30 秒）之前自己退出
  setTimeout(() => {
    logger.error('stop timed out');
    process.exit(1);
  }, 25_000).unref();

  await server.stop();
  await database.close();
  logger.info('stopped');
}

// ECS 停止任务时先发送 SIGTERM
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => void stop(signal));
}
