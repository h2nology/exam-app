import type { EnvConfig } from './config.ts';

/** 所有资源的名称：<项目>-<环境>-<用途> */
export const name = (cfg: EnvConfig, purpose: string): string =>
  `${cfg.project}-${cfg.env}-${purpose}`;

/** API 使用的数据库用户。名称含环境，因为 IAM 按它限制能登录哪个环境的数据库 */
export const dbUser = (cfg: EnvConfig): string => `${cfg.project}_${cfg.env}_app`;

/** 执行迁移的数据库用户，拥有所有的表。API 的用户只能读写数据，不能修改表结构 */
export const dbMigrator = (cfg: EnvConfig): string => `${cfg.project}_${cfg.env}_migrator`;

/** 保存正在运行的镜像标签的参数。由发布流程更新，IaC 只读取，也不创建它（infra/README.md） */
export const imageTagParameter = (cfg: EnvConfig): string => name(cfg, 'api-image-tag');

export const API_PORT = 8080;
export const HEALTH_PATH = '/api/health';
export const DB_PORT = 5432;
export const DB_NAME = 'exam';
