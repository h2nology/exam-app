import { execFileSync } from 'node:child_process';

/** 启动测试用的数据库。已经启动时立即返回；测试后保留，下次更快。 */
export default function startDatabase(): void {
  execFileSync('docker', ['compose', 'up', '-d', '--wait', 'db-test'], {
    cwd: new URL('../../..', import.meta.url),
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
