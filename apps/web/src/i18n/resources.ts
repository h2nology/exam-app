import type { Language } from './language';
import enCommon from './locales/en/common.json';
import enHome from './locales/en/home.json';
import jaCommon from './locales/ja/common.json';
import jaHome from './locales/ja/home.json';
import zhCommon from './locales/zh-CN/common.json';
import zhHome from './locales/zh-CN/home.json';

const zh = { common: zhCommon, home: zhHome };

/** 每个页面一个命名空间。缺少某种语言的键时，类型检查会报错 */
export const resources: Record<Language, typeof zh> = {
  'zh-CN': zh,
  ja: { common: jaCommon, home: jaHome },
  en: { common: enCommon, home: enHome },
};
