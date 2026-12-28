import { Agent, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Hono } from 'hono';
import { afterEach, expect, it } from 'vitest';
import { startServer } from '../src/server.ts';

// 与 ALB 一样重复使用连接
const agent = new Agent({ keepAlive: true, maxSockets: 1 });
afterEach(() => {
  agent.destroy();
});

/** 启动服务，并发送一个到 release() 才会响应的请求 */
async function setup(stopTimeoutMs?: number) {
  const { promise: released, resolve: release } = Promise.withResolvers<undefined>();
  const { promise: arrived, resolve: arrive } = Promise.withResolvers<undefined>();
  const app = new Hono().get('/slow', async (c) => {
    arrive(undefined);
    await released;
    return c.text('done');
  });
  const { promise: listening, resolve: listen } = Promise.withResolvers<AddressInfo>();
  const server = startServer(app, { port: 0, stopTimeoutMs, onListen: listen });
  const { port } = await listening;

  const response = new Promise<number | undefined>((resolve, reject) => {
    get({ host: '127.0.0.1', port, path: '/slow', agent }, (res) => {
      res.resume().on('end', () => {
        resolve(res.statusCode);
      });
    }).on('error', reject);
  });
  await arrived;
  return {
    server,
    response,
    release: () => {
      release(undefined);
    },
  };
}

it('停止时先完成进行中的请求，然后立即结束，不等连接空闲超时', async () => {
  const { server, response, release } = await setup();

  const stopped = server.stop();
  release();

  expect(await response).toBe(200);
  await stopped;
}, 3_000);

it('请求一直没有完成时，到时限后强制断开', async () => {
  const { server, response } = await setup(100);
  const failure = expect(response).rejects.toThrow('socket hang up');

  await server.stop();

  await failure;
}, 3_000);
