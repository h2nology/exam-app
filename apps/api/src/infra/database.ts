import { Signer, type SignerConfig } from '@aws-sdk/rds-signer';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import type { DatabaseSettings } from '../settings.ts';

export type Database = {
  db: NodePgDatabase;
  close: () => Promise<void>;
};

type LoginTarget = Pick<SignerConfig, 'hostname' | 'port' | 'username'>;

const createIamToken = (target: LoginTarget): Promise<string> => new Signer(target).getAuthToken();

export function connectionOptions(
  settings: DatabaseSettings,
  createToken: (target: Required<LoginTarget>) => Promise<string> = createIamToken,
): PoolConfig {
  const { host, port, name: database, user, password } = settings;
  const target = {
    host,
    port,
    database,
    user,
    // dev 和 test 的数据库暂停后，恢复可能要 30 秒以上（ADR-0006）
    connectionTimeoutMillis: 45_000,
  };
  if (password !== undefined) return { ...target, password, ssl: false };
  return {
    ...target,
    // 令牌 15 分钟过期，所以每次建立连接时重新生成
    password: () => createToken({ hostname: host, port, username: user }),
    // 只经过 VPC 内的私有地址，加密但不验证证书
    ssl: { rejectUnauthorized: false },
  };
}

/** 首次查询时才建立连接；空闲 10 秒后释放，让 dev 和 test 的数据库能自动暂停 */
export function connectDatabase(
  settings: DatabaseSettings,
  onIdleError: (error: Error) => void,
): Database {
  const pool = new Pool(connectionOptions(settings));
  pool.on('error', onIdleError);
  return { db: drizzle(pool), close: () => pool.end() };
}
