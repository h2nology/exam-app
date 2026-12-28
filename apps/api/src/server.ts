import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import type { Hono } from 'hono';
import type { AddressInfo } from 'node:net';

type Options = {
  port: number;
  /** 停止时最多等待多久。ECS 在 30 秒后强制结束进程，要留出关闭数据库连接的时间 */
  stopTimeoutMs?: number | undefined;
  onListen: (address: AddressInfo) => void;
};

export function startServer(
  app: Pick<Hono, 'fetch'>,
  { port, stopTimeoutMs = 20_000, onListen }: Options,
) {
  let stopping = false;
  const server = serve(
    {
      fetch: async (request, env) => {
        const response = await app.fetch(request, env);
        // 让 ALB 不再使用这个连接，避免新请求撞上正在关闭的连接
        if (stopping) response.headers.set('Connection', 'close');
        return response;
      },
      port,
      // 要比 ALB 的空闲时间（60 秒）长，否则 ALB 可能用到刚被关闭的连接而返回 502
      serverOptions: { keepAliveTimeout: 65_000 },
    },
    onListen,
  ) as Server;

  return {
    /** 不再接受新连接，处理完进行中的请求后结束；到时限时强制断开 */
    stop: () =>
      new Promise<void>((resolve) => {
        stopping = true;
        // close() 只关闭当时空闲的连接，之后响应完的连接要反复关闭
        const closingIdle = setInterval(() => {
          server.closeIdleConnections();
        }, 100);
        const deadline = setTimeout(() => {
          server.closeAllConnections();
        }, stopTimeoutMs);
        server.close(() => {
          clearInterval(closingIdle);
          clearTimeout(deadline);
          resolve();
        });
      }),
  };
}
