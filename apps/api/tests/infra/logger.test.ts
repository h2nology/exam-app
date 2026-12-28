import { DrizzleQueryError } from 'drizzle-orm/errors';
import { DatabaseError } from 'pg';
import { expect, it } from 'vitest';
import { createLogger } from '../../src/infra/logger.ts';

it('遮盖密码、令牌、Cookie 和邮箱', () => {
  let output = '';
  const logger = createLogger({ write: (line: string) => (output += line) });

  logger.info({
    password: 'v1',
    user: { email: 'v2', id: 'user-1' },
    session: { accessToken: 'v3', refreshToken: 'v4', idToken: 'v5' },
    headers: { authorization: 'v6', cookie: 'v7' },
    token: 'v8',
  });

  expect(output).not.toMatch(/v[1-8]/);
  expect(output).toContain('user-1');
});

it('查询失败时记录 SQL 和原因的代码，不记录任何值', () => {
  let output = '';
  const logger = createLogger({ write: (line: string) => (output += line) });
  const cause = Object.assign(
    new DatabaseError('invalid input syntax for type uuid: "someone@example.com"', 0, 'error'),
    {
      code: '23505',
      detail: 'Key (email)=(someone@example.com) already exists.',
      table: 'users',
      constraint: 'users_email_key',
    },
  );

  logger.error({
    err: new DrizzleQueryError('insert into users values ($1)', ['someone@example.com'], cause),
  });

  const { err } = JSON.parse(output) as { err: Record<string, unknown> };
  expect(err).toMatchObject({
    message: 'Failed query: insert into users values ($1)',
    cause: { code: '23505', table: 'users', constraint: 'users_email_key' },
  });
  expect(err['stack']).toContain('logger.test.ts');
  expect(output).not.toContain('someone@example.com');
});

it('JSON 格式错误时不记录原文', () => {
  let output = '';
  const logger = createLogger({ write: (line: string) => (output += line) });

  try {
    JSON.parse('hunter2xyz');
  } catch (err) {
    logger.error({ err });
  }

  expect(JSON.parse(output)).toMatchObject({ err: { type: 'SyntaxError' } });
  expect(output).not.toContain('hunter2');
});

it('也能记录不是 Error 的值', () => {
  let output = '';
  createLogger({ write: (line: string) => (output += line) }).error({ err: 'timeout' });

  expect(JSON.parse(output)).toMatchObject({ err: { message: 'timeout' } });
});

it('直接传入错误时，同样不记录参数的值', () => {
  let output = '';
  const logger = createLogger({ write: (line: string) => (output += line) });

  logger.error(new DrizzleQueryError('select $1', ['someone@example.com']));

  expect(output).toContain('select $1');
  expect(output).not.toContain('someone@example.com');
});
