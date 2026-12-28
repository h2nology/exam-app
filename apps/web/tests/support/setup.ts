import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { server } from './server.ts';

// 默认只等 1 秒，CI 的机器较慢时，第一次加载会超过。元素出现后立即继续，不会变慢
configure({ asyncUtilTimeout: 5_000 });

// jsdom 没有实现，而路由切换页面时会调用
vi.stubGlobal('scrollTo', () => undefined);

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});
