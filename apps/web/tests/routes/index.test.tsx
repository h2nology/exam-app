import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { renderApp } from '../support/render-app';
import { healthy, server } from '../support/server';

it.each([
  ['zh-CN', '服务正常'],
  ['ja', 'サービスは正常です'],
  ['en', 'The service is running'],
] as const)('界面语言为 %s 时显示「%s」', async (language, text) => {
  await renderApp('/', language);

  expect(await screen.findByText(text)).toBeVisible();
  expect(document.documentElement).toHaveAttribute('lang', language);
});

it('页面标题取自多语言资源', async () => {
  await renderApp('/', 'ja');

  await screen.findByText('サービスは正常です');
  expect(document.title).toBe('AWS認定 試験対策');
});

it('等待响应时提示正在确认', async () => {
  server.use(http.get('*/api/health', () => new Promise<never>(() => undefined)));

  await renderApp('/');

  expect(await screen.findByRole('status')).toHaveTextContent('正在确认服务状态');
});

it.each([
  ['API 返回错误', () => HttpResponse.json({ code: 'INTERNAL_ERROR' }, { status: 500 })],
  ['网络中断', () => HttpResponse.error()],
])('%s时说明问题，重试成功后恢复正常', async (_, respond) => {
  server.use(http.get('*/api/health', respond));
  await renderApp('/');
  expect(await screen.findByRole('alert')).toHaveTextContent('暂时无法连接服务');

  server.use(healthy);
  await userEvent.click(screen.getByRole('button', { name: '重试' }));

  expect(await screen.findByText('服务正常')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('网址不存在时说明原因，并能返回首页', async () => {
  await renderApp('/no-such-page');
  expect(await screen.findByRole('heading', { name: '找不到这个页面' })).toBeVisible();

  await userEvent.click(screen.getByRole('link', { name: '返回首页' }));

  expect(await screen.findByText('服务正常')).toBeVisible();
});
