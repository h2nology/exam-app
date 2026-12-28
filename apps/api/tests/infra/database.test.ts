import { sql } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';
import { connectDatabase, connectionOptions, type Database } from '../../src/infra/database.ts';

const local = {
  host: '127.0.0.1',
  port: 55432,
  name: 'exam',
  user: 'exam',
  password: 'local-only',
};

let database: Database | undefined;
afterEach(async () => {
  await database?.close();
  database = undefined;
});

it('能在 PostgreSQL 17 上执行查询', async () => {
  database = connectDatabase(local, () => undefined);

  const { rows } = await database.db.execute(sql`show server_version_num`);

  expect(Number(rows[0]?.['server_version_num'])).toBeGreaterThanOrEqual(170000);
  expect(Number(rows[0]?.['server_version_num'])).toBeLessThan(180000);
});

it('空闲的连接被数据库断开时通知调用方，而不是让进程崩溃', async () => {
  const errors: Error[] = [];
  database = connectDatabase(local, (error) => errors.push(error));
  const { rows } = await database.db.execute(sql`select pg_backend_pid() as pid`);

  const other = connectDatabase(local, () => undefined);
  await other.db.execute(sql`select pg_terminate_backend(${rows[0]?.['pid']}::int)`);
  await other.close();

  await expect.poll(() => errors.length).toBe(1);
});

it('有密码时用密码登录，不加密', () => {
  expect(connectionOptions(local)).toMatchObject({ password: 'local-only', ssl: false });
});

it('没有密码时用 IAM 令牌登录，并加密连接', async () => {
  const cloud = { host: 'db.example.internal', port: 5432, name: 'exam', user: 'exam_dev_app' };

  const options = connectionOptions(cloud, (target) =>
    Promise.resolve(`token:${target.username}@${target.hostname}:${String(target.port)}`),
  );

  expect(options.ssl).toEqual({ rejectUnauthorized: false });
  expect(await (options.password as () => Promise<string>)()).toBe(
    'token:exam_dev_app@db.example.internal:5432',
  );
});
