import { execFileSync } from 'node:child_process';

/** 删除测试启动的容器，下次从空的数据库开始 */
export default function removeStack(): void {
  execFileSync('docker', ['compose', 'down', '--volumes'], {
    cwd: new URL('..', import.meta.url),
    stdio: 'ignore',
  });
}
