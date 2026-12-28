import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const testDir = defineBddConfig({
  featuresRoot: '../scrum/backlog/features',
  features: '../scrum/backlog/features/**/*.feature',
  steps: ['steps/**/*.ts', 'support/fixtures.ts'],
});

// 指定 E2E_BASE_URL 时测试已有的环境，否则自己启动一套
const target = process.env['E2E_BASE_URL'];
const API_ORIGIN = 'http://127.0.0.1:18080';
const WEB_ORIGIN = 'http://127.0.0.1:14173';

export default defineConfig({
  testDir,
  outputDir: 'test-results/artifacts',
  fullyParallel: true,
  // 不重试：结果不稳定时要找出原因
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/results.json' }],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL: target ?? WEB_ORIGIN,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // 平时只运行 Chromium；发布前设置 E2E_ALL_BROWSERS=1 运行全部（ADR-0009）。
  // Edge 与 Chrome 使用相同的引擎，不单独运行
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    ...(process.env['E2E_ALL_BROWSERS'] === '1'
      ? [
          { name: 'firefox', use: devices['Desktop Firefox'] },
          { name: 'webkit', use: devices['Desktop Safari'] },
          { name: 'phone', use: devices['iPhone 15'] },
        ]
      : []),
  ],
  ...(target === undefined && {
    globalTeardown: './support/remove-stack.ts',
    webServer: [
      {
        name: 'api',
        command: 'docker compose up --build --force-recreate',
        url: `${API_ORIGIN}/api/health`,
        timeout: 300_000,
        gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
      },
      {
        name: 'web',
        command:
          'pnpm --filter @exam/web build && pnpm --filter @exam/web preview --host 127.0.0.1 --port 14173 --strictPort',
        url: WEB_ORIGIN,
        env: { API_ORIGIN },
      },
    ],
  }),
});
