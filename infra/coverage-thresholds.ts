import { readFileSync } from 'node:fs';

const { coverageThreshold: value } = JSON.parse(
  readFileSync(new URL('../scrum/config.json', import.meta.url), 'utf8'),
) as { coverageThreshold: unknown };

// 读不到或太低时 vitest 不会报错，所以在这里检查。下限见 definition-of-done.md
if (typeof value !== 'number' || value < 80 || value > 100) {
  throw new Error('scrum/config.json 的 coverageThreshold 必须是 80～100 的数字');
}

/** 各类单体测试覆盖率的下限，由 scrum/config.json 决定 */
export const coverageThresholds = {
  lines: value,
  branches: value,
  functions: value,
  statements: value,
};
