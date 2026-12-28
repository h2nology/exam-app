import { createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { App } from '@/app';
import { createI18n } from '@/i18n';
import type { Language } from '@/i18n/language';

/** 像用户一样打开一个网址 */
export async function renderApp(path: string, language: Language = 'zh-CN') {
  const i18n = await createI18n(language);
  return render(<App i18n={i18n} history={createMemoryHistory({ initialEntries: [path] })} />);
}
