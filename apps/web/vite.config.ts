import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { coverageThresholds } from '../../infra/coverage-thresholds.ts';
import { CONTENT_SECURITY_POLICY } from '../../infra/lib/content-security-policy.ts';

// 与云上一样，前端和 API 使用同一个网址
const proxy = { '/api': process.env['API_ORIGIN'] ?? 'http://127.0.0.1:8080' };

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      generatedRouteTree: 'src/routeTree.gen.ts',
      quoteStyle: 'single',
    }),
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': path.join(import.meta.dirname, 'src') } },
  server: { proxy },
  preview: { proxy, headers: { 'Content-Security-Policy': CONTENT_SECURITY_POLICY } },
  // 内容安全策略不允许 data: 形式的字体
  build: { assetsInlineLimit: 0 },
  test: {
    environment: 'jsdom',
    // 要长于 tests/support/setup.ts 中等待元素的时间
    testTimeout: 20_000,
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: 'tests/support/setup.ts',
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        // 只有启动的步骤，由 E2E 测试覆盖
        'src/main.tsx',
        // 自动生成
        'src/**/*.gen.ts',
        // 由 shadcn CLI 添加，不属于业务代码（ADR-0005）
        'src/components/ui/**',
      ],
      thresholds: coverageThresholds,
    },
  },
});
