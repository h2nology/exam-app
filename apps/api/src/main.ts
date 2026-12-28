import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { connectDatabase } from './infra/database.ts';
import { createLogger } from './infra/logger.ts';
import { parseSettings } from './settings.ts';

const logger = createLogger();
const settings = parseSettings(process.env);
const database = connectDatabase(settings.database, (err) => {
  logger.warn({ err }, 'idle database connection lost');
});
const app = createApp({ logger, version: settings.version });

const server = serve(
  {
    fetch: app.fetch,
    port: settings.port,
    // 要比 ALB 的空闲时间（60 秒）长，否则 ALB 可能用到刚被关闭的连接而返回 502
    serverOptions: { keepAliveTimeout: 65_000 },
  },
  ({ port }) => {
    logger.info({ port, env: settings.env, version: settings.version }, 'started');
  },
);

// ECS 停止任务时先发 SIGTERM：不再接受新请求，处理完进行中的请求后退出
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    logger.info({ signal }, 'stopping');
    server.close(() => {
      void database.close().then(() => {
        logger.info('stopped');
      });
    });
  });
}
