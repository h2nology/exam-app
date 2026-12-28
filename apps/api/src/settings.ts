import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);

const environmentVariables = z
  .object({
    APP_ENV: z.enum(['local', 'dev', 'test', 'prod']),
    APP_VERSION: z.string().min(1).default('unknown'),
    PORT: port,
    DB_HOST: z.string().min(1),
    DB_PORT: port,
    DB_NAME: z.string().min(1),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1).optional(),
  })
  .refine((env) => (env.APP_ENV === 'local') === (env.DB_PASSWORD !== undefined), {
    path: ['DB_PASSWORD'],
    error: '本地环境必须设置；云上的环境用 IAM 登录，不能设置',
    // 其他变量有错误时也检查，一次列出全部问题
    when: ({ value }) => typeof value === 'object' && value !== null && 'APP_ENV' in value,
  });

export type DatabaseSettings = {
  host: string;
  port: number;
  name: string;
  user: string;
  /** 只有本地环境使用；没有时用 IAM 登录 */
  password?: string;
};

export type Settings = {
  env: 'local' | 'dev' | 'test' | 'prod';
  port: number;
  version: string;
  database: DatabaseSettings;
};

/** 检查环境变量；有缺少或错误时抛出，让进程拒绝启动 */
export function parseSettings(source: Record<string, string | undefined>): Settings {
  const result = environmentVariables.safeParse(source);
  if (!result.success) {
    throw new Error(`环境变量有错误：\n${z.prettifyError(result.error)}`);
  }
  const env = result.data;
  return {
    env: env.APP_ENV,
    port: env.PORT,
    version: env.APP_VERSION,
    database: {
      host: env.DB_HOST,
      port: env.DB_PORT,
      name: env.DB_NAME,
      user: env.DB_USER,
      ...(env.DB_PASSWORD !== undefined && { password: env.DB_PASSWORD }),
    },
  };
}
