import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import type { Logger } from './infra/logger.ts';
import { healthRoutes } from './routes/health.ts';

const HEALTH_PATH = '/api/health';

type Dependencies = { logger: Logger; version: string };

export function createApp({ logger, version }: Dependencies) {
  const app = new Hono<{ Variables: { requestId: string } }>();

  app.use(async (c, next) => {
    const startedAt = performance.now();
    const requestId = randomUUID();
    c.set('requestId', requestId);

    await next();

    c.header('X-Request-Id', requestId);
    const { path } = c.req;
    const { status } = c.res;
    // 负载均衡器和外部监控每隔几秒访问一次，成功时不记录
    if (path === HEALTH_PATH && status === 200) return;
    const durationMs = Math.round(performance.now() - startedAt);
    // path 不含查询参数，其中可能有登录用的授权码（宪法 R-002）
    logger.info({ requestId, method: c.req.method, path, status, durationMs }, 'request');
  });

  app.route(HEALTH_PATH, healthRoutes(version));

  // 错误只返回代码，由前端查找对应语言的文字（宪法 R-003）
  app.notFound((c) => c.json({ code: 'NOT_FOUND', requestId: c.var.requestId }, 404));
  app.onError((err, c) => {
    const { requestId } = c.var;
    logger.error({ requestId, err }, 'unexpected error');
    return c.json({ code: 'INTERNAL_ERROR', requestId }, 500);
  });

  return app;
}
