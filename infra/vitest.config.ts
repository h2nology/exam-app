import { defineConfig } from 'vitest/config';
import { coverageThresholds } from './coverage-thresholds.ts';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      include: ['lib/**'],
      thresholds: coverageThresholds,
    },
  },
});
