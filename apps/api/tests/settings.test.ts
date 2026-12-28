import { describe, expect, it } from 'vitest';
import { parseSettings } from '../src/settings.ts';

const cloud = {
  APP_ENV: 'dev',
  PORT: '8080',
  DB_HOST: 'db.example.internal',
  DB_PORT: '5432',
  DB_NAME: 'exam',
  DB_USER: 'exam_dev_app',
};

describe('parseSettings', () => {
  it('把环境变量转换成设置，未指定版本时为 unknown', () => {
    expect(parseSettings(cloud)).toEqual({
      env: 'dev',
      port: 8080,
      version: 'unknown',
      database: { host: 'db.example.internal', port: 5432, name: 'exam', user: 'exam_dev_app' },
    });
  });

  it('读取版本和本地数据库的密码', () => {
    const settings = parseSettings({
      ...cloud,
      APP_ENV: 'local',
      APP_VERSION: 'abc1234',
      DB_PASSWORD: 'pw',
    });

    expect(settings.version).toBe('abc1234');
    expect(settings.database.password).toBe('pw');
  });

  it('缺少必需的变量时抛出错误，并列出变量名', () => {
    expect(() => parseSettings({ ...cloud, DB_HOST: undefined, PORT: '' })).toThrow(
      /PORT[\s\S]*DB_HOST/,
    );
  });

  it.each(['0', '65536', '80.5', 'abc'])('端口为 %s 时抛出错误', (PORT) => {
    expect(() => parseSettings({ ...cloud, PORT })).toThrow(/PORT/);
  });

  it('云上的环境不接受数据库密码，只能用 IAM 登录', () => {
    expect(() => parseSettings({ ...cloud, DB_PASSWORD: 'pw' })).toThrow(/DB_PASSWORD/);
  });

  it('本地环境必须有数据库密码', () => {
    expect(() => parseSettings({ ...cloud, APP_ENV: 'local' })).toThrow(/DB_PASSWORD/);
  });

  it('错误信息不包含变量的值', () => {
    expect(() => parseSettings({ ...cloud, DB_PASSWORD: 's3cret' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('s3cret') as string }),
    );
  });
});
