# ADR-0008: 用 TypeScript 严格模式、ESLint 和 Prettier 保证代码质量

- 状态：Accepted
- 日期：2026-12-27

## 背景

Definition of Done 要求静态检查、格式检查和类型检查全部通过。用户要求业务代码禁止使用 `any`，并用 lint 强制执行。

## 决定

- **类型检查**：TypeScript **6.0**，开启 `strict` 和 `noUncheckedIndexedAccess`。最新的 7.1 暂不使用，因为 typescript-eslint 8.77 只支持低于 6.1 的版本；支持后再升级。
- **静态检查**：ESLint 10 + typescript-eslint，使用需要类型信息的严格规则集。
- **禁止 `any`**：`no-explicit-any` 设为错误，并开启 `no-unsafe-*` 系列规则，防止第三方库返回的 `any` 混入。
- **格式**：Prettier 3。
- **无障碍的静态检查**：`eslint-plugin-jsx-a11y` 尚未声明支持 ESLint 10，暂不使用，改由 E2E 测试中的 axe 检查（ADR-0009）。

## 考虑过的方案

评分前排除：无

权重：与 selection-criteria.md 相同。

| 标准（权重） | ESLint + Prettier | Biome |
| --- | --- | --- |
| C1 与项目的匹配度（25） | 5：不仅禁止写 any，还能发现 any 的扩散 | 4：能禁止写 any，但对 any 扩散的检查较弱 |
| C2 团队熟悉度（20） | 4：Node.js 开发者最常见的组合 | 3：较新的工具，规则名称不同 |
| C3 可扩展性（5） | 4：代码变多后检查会变慢 | 5：速度很快 |
| C4 可维护性（15） | 4：规则最多、资料最全，但要维护两个工具的配置 | 4：一个工具同时负责检查和格式，规则较少 |
| C5 成本（20） | 4：免费，配置稍多 | 5：免费，配置最少 |
| C6 安全（10） | 4：有较多发现安全问题的规则 | 3：安全类规则较少 |
| C7 与其他选择的配合（5） | 5：支持 React、测试和 CDK 代码 | 4：支持 React，但没有 ESLint 那样丰富的插件 |
| **加权总分** | **4.30** | **3.95** |

## 理由

两者差距不大。决定因素是你对禁止 `any` 的要求：typescript-eslint 能利用类型信息，发现隐式混入的 `any`。

## 放弃了什么

- **速度**：需要类型信息的检查比 Biome 慢，提交前只检查改动的文件，CI 中检查全部。
- **TypeScript 7**：暂时用不上它的编译速度，要等 typescript-eslint 支持。
- 需要维护两个工具的配置。

## 依据的资料（2026-12-27 查阅）

- npm registry：typescript 7.1.2（最新）和 6.0.3、typescript-eslint 8.77.0（要求 typescript >=4.8.4 <6.1.0）、eslint 10.17.0、prettier 3.10.3、@biomejs/biome 2.6.12、eslint-plugin-jsx-a11y 6.10.2（支持到 ESLint 9）
