import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderApp } from '../support/render-app';

vi.mock('@/features/health/service-status', () => ({
  ServiceStatus: () => {
    throw new Error('内部细节');
  },
}));

it.each([
  ['zh-CN', '页面出错了', '重新加载'],
  ['ja', 'エラーが発生しました', '再読み込み'],
  ['en', 'Something went wrong', 'Reload'],
] as const)('页面出错时用 %s 说明，不显示细节，并能重新加载', async (language, title, reload) => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);

  await renderApp('/?from=mail', language);

  expect(await screen.findByRole('alert')).toHaveTextContent(title);
  expect(screen.getByRole('link', { name: reload })).toHaveAttribute('href', '/?from=mail');
  expect(document.body).not.toHaveTextContent('内部细节');
});
