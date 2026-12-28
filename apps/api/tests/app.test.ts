import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createLogger } from '../src/infra/logger.ts';

function setup() {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({
    write: (line: string) => lines.push(JSON.parse(line) as Record<string, unknown>),
  });
  return { app: createApp({ logger, version: 'abc1234' }), lines };
}

describe('GET /api/health', () => {
  it('返回正常状态和版本', async () => {
    const res = await setup().app.request('/api/health');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', version: 'abc1234' });
  });

  it('不记录成功的健康检查，避免日志被它占满', async () => {
    const { app, lines } = setup();

    await app.request('/api/health');

    expect(lines).toEqual([]);
  });
});

describe('共通处理', () => {
  it('不存在的接口返回错误代码和请求 ID', async () => {
    const res = await setup().app.request('/api/nothing');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      code: 'NOT_FOUND',
      requestId: res.headers.get('x-request-id'),
    });
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('不采用请求方指定的请求 ID', async () => {
    const res = await setup().app.request('/api/nothing', {
      headers: { 'x-request-id': 'forged' },
    });

    expect(res.headers.get('x-request-id')).not.toBe('forged');
  });

  it('记录请求，但不记录查询参数', async () => {
    const { app, lines } = setup();

    const res = await app.request('/api/nothing?code=secret-code');

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 'info',
      msg: 'request',
      method: 'GET',
      path: '/api/nothing',
      status: 404,
      requestId: res.headers.get('x-request-id'),
    });
    expect(lines[0]?.['durationMs']).toBeTypeOf('number');
    expect(JSON.stringify(lines)).not.toContain('secret-code');
  });

  it('发生意外错误时返回 500，细节只写入日志', async () => {
    const { app, lines } = setup();
    app.get('/api/broken', () => {
      throw new Error('内部细节');
    });

    const res = await app.request('/api/broken');
    const requestId = res.headers.get('x-request-id');

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ code: 'INTERNAL_ERROR', requestId });
    expect(lines.find((line) => line['level'] === 'error')).toMatchObject({
      requestId,
      err: { message: '内部细节' },
    });
  });
});
