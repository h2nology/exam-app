import { test as base } from 'playwright-bdd';
import { HomePage } from './home-page.ts';

export const test = base.extend<{ home: HomePage }>({
  home: async ({ browser, contextOptions, baseURL }, use) => {
    const home = new HomePage(browser, { ...contextOptions, ...(baseURL && { baseURL }) });
    await use(home);
    await home.close();
  },
});
