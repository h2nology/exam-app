import type { Browser, BrowserContext, BrowserContextOptions, Page } from '@playwright/test';

/** 首页。浏览器的语言必须在打开之前决定，所以由它自己打开浏览器窗口 */
export class HomePage {
  locale = 'zh-CN';
  readonly #browser: Browser;
  readonly #options: BrowserContextOptions;
  #context: BrowserContext | undefined;
  #page: Page | undefined;

  constructor(browser: Browser, options: BrowserContextOptions) {
    this.#browser = browser;
    this.#options = options;
  }

  async open(): Promise<void> {
    this.#context = await this.#browser.newContext({ ...this.#options, locale: this.locale });
    this.#page = await this.#context.newPage();
    await this.#page.goto('/');
  }

  async close(): Promise<void> {
    await this.#context?.close();
  }

  get page(): Page {
    if (!this.#page) throw new Error('还没有打开首页');
    return this.#page;
  }

  /** 服务状态，确认中的除外 */
  get serviceStatus() {
    return this.page.locator('[role=status]:not([aria-busy])');
  }
}
