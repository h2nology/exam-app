# ADR-0015: 后端轻量分层，测试放在单独的 tests 目录

- 状态：Accepted
- 日期：2026-12-27

## 背景

ADR-0001 选定了 pnpm workspaces，还需要决定目录结构、分层和测试的位置。判分和组卷规则会被多个功能使用，并要求单体测试覆盖率不低于 80%。

各工具的官方文档查阅结果：

- **Hono**：没有规定整体结构，建议按资源拆分文件，用 `app.route()` 组合，并避免把处理函数写成脱离路由的 controller 类。
- **React**：没有官方的目录结构。
- **shadcn/ui**：monorepo 模板把组件放在 `packages/ui`。
- **Vitest**：默认匹配任意位置的 `*.test.ts`，测试可以放在单独的目录。
- **pnpm**：只要求在根目录放置 `pnpm-workspace.yaml`。

## 决定

- **应用**：`apps/web`（前端）、`apps/api`（后端）、`e2e`（E2E 测试）、`infra`（CDK）。
- **后端分层**：`routes` → `usecases` → `domain`，由 `infra` 实现对数据库和 Cognito 的访问。
- **依赖规则**：`domain` 不依赖其他层和外部库；`usecases` 不依赖 Hono 和 Drizzle；只有 `infra` 使用 Drizzle 和 AWS SDK。用 ESLint 检查。
- **测试**：每个应用中 `tests/` 与 `src/` 并列，目录结构对应。
- **前后端共用的类型**：从 `openapi.yaml` 生成，不直接互相引用源代码。

## 考虑过的方案

- **按功能拆分后端**：改一个功能时文件集中，但共用的判分规则容易重复，或产生交叉依赖。
- **测试放在代码旁边**：容易找到，但业务目录中会混有测试文件。
- **组件放在 `packages/ui`**：这是 shadcn/ui 的 monorepo 模板的做法。目前只有一个前端应用使用组件，所以放在 `apps/web/src/components/ui`；出现第二个前端应用时再拆分。

## 理由

官方没有规定整体结构，所以采用常见的分层架构，并只保留四层。判分和组卷规则放在不依赖外部的 `domain` 中，可以不启动数据库就完整测试。

## 放弃了什么

- 简单的查询也要经过几层，文件会多一些。
- 修改代码和测试时，需要在两个目录之间切换。
- `infra/` 的 CDK 测试放在 `test/`，沿用 CDK 项目的习惯，与应用的 `tests/` 名称不同。

## 依据的资料（2026-12-27 查阅）

- https://hono.dev/docs/guides/best-practices
- https://vitest.dev/config/include
- https://ui.shadcn.com/docs/monorepo
- https://pnpm.io/workspaces
- https://react.dev/learn/build-a-react-app-from-scratch
- https://tanstack.com/router/latest/docs/framework/react/routing/file-based-routing
- 未核实：CDK 的 `bin/`、`lib/`、`test/` 布局（查阅的最佳实践页面没有写明）
