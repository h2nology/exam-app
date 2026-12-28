import { defineConfig } from 'vitest/config';
import { coverageThresholds } from '../../infra/coverage-thresholds.ts';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: 'tests/start-database.ts',
    coverage: {
      include: ['src/**'],
      // 只有启动和关闭的步骤，由 E2E 测试覆盖
      exclude: ['src/main.ts'],
      thresholds: coverageThresholds,
    },
  },
});
