export const languages = ['zh-CN', 'ja', 'en'] as const;
export type Language = (typeof languages)[number];

const baseOf = (tag: string) => tag.split('-')[0]?.toLowerCase();

/** 按浏览器设置的优先顺序，选择第一个支持的语言；都不支持时使用英文 */
export function detectLanguage(browserLanguages: readonly string[]): Language {
  for (const tag of browserLanguages) {
    const match = languages.find((language) => baseOf(language) === baseOf(tag));
    if (match) return match;
  }
  return 'en';
}
