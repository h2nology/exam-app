import { expect, it } from 'vitest';
import { detectLanguage } from '@/i18n/language';

it.each([
  [['ja-JP', 'en-US'], 'ja'],
  [['zh-CN'], 'zh-CN'],
  [['zh-TW'], 'zh-CN'],
  [['EN-gb'], 'en'],
  [['fr-FR', 'ja'], 'ja'],
  [['fr-FR'], 'en'],
  [[], 'en'],
])('浏览器语言为 %j 时使用 %s', (browserLanguages, expected) => {
  expect(detectLanguage(browserLanguages)).toBe(expected);
});
