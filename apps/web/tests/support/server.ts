import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

export const healthy = http.get('*/api/health', () =>
  HttpResponse.json({ status: 'ok', version: 'abc1234' }),
);

/** 模拟 API。默认一切正常，测试中用 server.use() 改变个别响应 */
export const server = setupServer(healthy);
