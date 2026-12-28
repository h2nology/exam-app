import { Hono } from 'hono';

/** 只表示进程能处理请求。不访问数据库，否则会让 dev 和 test 的数据库无法自动暂停 */
export const healthRoutes = (version: string) =>
  new Hono().get('/', (c) => c.json({ status: 'ok', version }));
