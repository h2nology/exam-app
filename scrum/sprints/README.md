# Sprint 报告的统计方法

每个 Sprint 使用相同的方法，数字才能互相比较。模块名称不能修改。

## 代码量

| 模块 | 目录 | 不计入 |
| --- | --- | --- |
| 前端 | `apps/web/src` | `components/ui/`（由 shadcn CLI 添加）、`*.gen.ts`（自动生成） |
| 后端 | `apps/api/src` | 无 |
| IaC | `infra/bin`、`infra/lib` | 无 |

- **行数**：用 `git ls-files` 列出文件，再用 `wc -l` 统计，包含空行和注释，也包含 CSS 和界面文字的 JSON。
- **变更**：`git diff --shortstat <第一个 Story 的合并提交>^1 <最后一个 Story 的合并提交> -- <目录>`，排除的文件与上表相同。
- 测试、设置文件、`e2e/` 和 `design-workbench/` 不计入。

## 测试

- **单体测试数和覆盖率**：运行 `pnpm test`。总覆盖率用三个包的「已覆盖数」和「总数」分别相加后计算，不取百分比的平均值。
- **E2E 场景数**：Scenario Outline 按展开后的数量计算，同一场景在多个浏览器上运行只算一个。
- **单体测试密度**：单体测试数 ÷ 三个模块的总行数 × 1000。
