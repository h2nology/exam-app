import { beforeEach, expect, it, vi } from 'vitest';
import { followSystemColorScheme } from '@/lib/color-scheme';

const isDark = () => document.documentElement.classList.contains('dark');

/** 模拟系统的深浅设置 */
function fakeSystem(matches: boolean) {
  const query = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal('matchMedia', (text: string) => {
    expect(text).toBe('(prefers-color-scheme: dark)');
    return query;
  });
  return (dark: boolean) => {
    query.matches = dark;
    query.dispatchEvent(new Event('change'));
  };
}

beforeEach(() => {
  document.documentElement.classList.remove('dark');
});

it('系统为浅色时使用浅色', () => {
  fakeSystem(false);
  followSystemColorScheme();
  expect(isDark()).toBe(false);
});

it('系统为深色时使用深色，并跟随之后的变化', () => {
  const change = fakeSystem(true);
  followSystemColorScheme();
  expect(isDark()).toBe(true);

  change(false);
  expect(isDark()).toBe(false);
});
