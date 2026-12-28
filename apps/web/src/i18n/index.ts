import i18next, { type i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from './language';
import { resources } from './resources';

/** 读屏软件和字体都按 html 的 lang 选择语言，所以与界面语言保持一致 */
export async function createI18n(language: Language): Promise<i18n> {
  const instance = i18next.createInstance();
  instance.on('languageChanged', (current) => {
    document.documentElement.lang = current;
  });
  await instance.use(initReactI18next).init({
    lng: language,
    resources,
    defaultNS: 'common',
    // React 已经转义
    interpolation: { escapeValue: false },
  });
  return instance;
}
