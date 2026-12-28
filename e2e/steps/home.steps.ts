import { AxeBuilder } from '@axe-core/playwright';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { test } from '../support/fixtures.ts';

const { Given, When, Then } = createBdd(test);

Given('浏览器的语言是 {string}', ({ home }, locale: string) => {
  home.locale = locale;
});

When('考生打开首页', async ({ home }) => {
  await home.open();
});

Then('页面显示 {string}', async ({ home }, text: string) => {
  await expect(home.page.getByText(text, { exact: true })).toBeVisible();
});

Then('页面符合 WCAG 2.2 AA 的自动检查', async ({ home }) => {
  await expect(home.serviceStatus).toBeVisible();
  const { violations } = await new AxeBuilder({ page: home.page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations).toEqual([]);
});
