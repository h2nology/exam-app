# ADR-0009: 用 Vitest 做单体测试，用 Playwright + playwright-bdd 做 E2E 测试

- 状态：Accepted
- 日期：2026-12-27

## 背景

单体测试要测量行、分支、函数、语句四类覆盖率，每类不低于 80%。E2E 测试必须直接执行 `scrum/backlog/features/` 中的 Gherkin，并覆盖 Chrome、Edge、Safari、Firefox 和手机尺寸（goal.md）。

## 决定

- **单体测试**：Vitest 5 + `@vitest/coverage-v8`，前端组件配合 Testing Library。覆盖率门槛写进配置，不达标就失败。
- **E2E 测试**：Playwright + playwright-bdd 10，直接读取 feature 文件。
- **无障碍检查**：在 E2E 测试中运行 `@axe-core/playwright`（NFR-REG-07）。
- **负载测试**：k6，上线前用来验证 NFR-PERF-02 和 NFR-PERF-04，只作为工具运行，不包含在产品中。

下表比较的是 E2E 的执行方式；单体测试选 Vitest，因为它与 Vite 共用配置，而 Jest 需要另外配置 TypeScript 和 ESM。

## 考虑过的方案

评分前排除：不能执行 Gherkin 的方式，例如只用 Playwright 自带的测试写法（流程的硬性要求）

权重：与 selection-criteria.md 相同。

| 标准（权重） | Playwright + playwright-bdd | Cucumber.js + Playwright | Cypress + Cucumber 插件 |
| --- | --- | --- | --- |
| C1 与项目的匹配度（25） | 5：直接执行 Gherkin，支持三种浏览器引擎和手机尺寸 | 4：Gherkin 支持最完整，但浏览器管理要自己写 | 3：对 Safari 引擎的支持较弱 |
| C2 团队熟悉度（20） | 4：Playwright 是主流工具，Gherkin 部分容易学 | 4：两者都是主流工具 | 3：写法与普通异步代码不同 |
| C3 可扩展性（5） | 5：自带并行和分片 | 4：能并行，但资源要自己管理 | 3：并行通常依赖付费服务 |
| C4 可维护性（15） | 4：Playwright 维护活跃；playwright-bdd 是较小的社区项目 | 4：Cucumber 历史最长，但衔接代码要自己维护 | 3：Gherkin 依靠社区插件 |
| C5 成本（20） | 5：免费，自带报告、截图和重试 | 3：免费，但要自己实现截图、重试和报告 | 3：基本功能免费，部分功能付费 |
| C6 安全（10） | 4：MIT 和 Apache-2.0 许可 | 4：MIT 和 Apache-2.0 许可 | 4：MIT 许可 |
| C7 与其他选择的配合（5） | 5：与 TypeScript 和 CI 直接配合 | 4：能配合，但 TypeScript 要额外配置 | 4：支持 TypeScript |
| **加权总分** | **4.55** | **3.80** | **3.15** |

## 理由

playwright-bdd 能直接使用 Playwright 自带的并行、截图和重试，又能执行 Gherkin，需要自己写的代码最少。

## 放弃了什么

- **依赖较小的社区项目**：如果 playwright-bdd 停止维护，要改用 Cucumber.js；步骤代码以 Playwright 的操作为主，大部分可以保留。
- Playwright 的 WebKit 不等于真正的 Safari，上线前要在真实的 iPhone 上人工检查。
- 三种浏览器都运行会变慢，所以平时只运行 Chromium，发布前运行全部。

## 依据的资料（2026-12-27 查阅）

- npm registry：vitest 5.1.2（支持 vite 8 和 Node.js 26）、@playwright/test 1.66.1、playwright-bdd 10.0.0（要求 Playwright 1.53 以上）、@cucumber/cucumber 13.3.0、@axe-core/playwright 4.14.1（MPL-2.0）
- 未核实：Cypress 目前的功能和收费
