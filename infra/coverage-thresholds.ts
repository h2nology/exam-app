import { readFileSync } from 'node:fs';

const { coverageThreshold: value } = JSON.parse(
  readFileSync(new URL('../scrum/config.json', import.meta.url), 'utf8'),
) as { coverageThreshold: unknown };

// 读不到时 vitest 会不检查覆盖率，所以在这里报错
if (typeof value !== 'number') throw new Error('scrum/config.json 中没有 coverageThreshold');

/** 各类单体测试覆盖率的下限，由 scrum/config.json 决定 */
export const coverageThresholds = {
  lines: value,
  branches: value,
  functions: value,
  statements: value,
};
