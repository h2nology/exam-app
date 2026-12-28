import { describe, expect, it } from 'vitest';
import { languages } from '@/i18n/language';
import { resources } from '@/i18n/resources';

/** 把嵌套的文字展开成 { '命名空间.键': 文字 } */
function flatten(value: unknown, prefix = ''): Record<string, string> {
  if (typeof value === 'string') return { [prefix]: value };
  return Object.assign(
    {},
    ...Object.entries(value as object).map(([key, child]) =>
      flatten(child, prefix ? `${prefix}.${key}` : key),
    ),
  ) as Record<string, string>;
}

describe.each(languages)('%s 的界面文字', (language) => {
  const texts = flatten(resources[language]);

  it('与中文的键完全一致', () => {
    expect(Object.keys(texts).sort()).toEqual(Object.keys(flatten(resources['zh-CN'])).sort());
  });

  it('没有空的文字', () => {
    expect(Object.entries(texts).filter(([, text]) => text.trim() === '')).toEqual([]);
  });
});
