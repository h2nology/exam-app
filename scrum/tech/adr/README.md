# ADR 一览

选型标准见 [selection-criteria.md](selection-criteria.md)。

| 编号 | 标题 | 状态 |
| --- | --- | --- |
| [ADR-0001](ADR-0001-monorepo-pnpm.md) | 用 pnpm workspaces 管理单一仓库 | Accepted |
| [ADR-0002](ADR-0002-spa-fargate-api.md) | 在 AWS 东京区域采用 SPA + Fargate API，用 CDK 管理 | Accepted |
| [ADR-0003](ADR-0003-backend-hono.md) | 后端用 TypeScript + Hono + Zod | Accepted |
| [ADR-0004](ADR-0004-frontend-react-vite.md) | 前端用 React + Vite，多语言用 i18next | Accepted |
| [ADR-0005](ADR-0005-ui-shadcn.md) | UI 组件用 shadcn/ui + Tailwind CSS | Accepted |
| [ADR-0006](ADR-0006-database-aurora-serverless-v2.md) | 数据库用 Aurora Serverless v2（PostgreSQL） | Accepted |
| [ADR-0007](ADR-0007-auth-cognito.md) | 用户认证用 Amazon Cognito | Accepted |
| [ADR-0008](ADR-0008-code-quality-eslint.md) | 用 TypeScript 严格模式、ESLint 和 Prettier 保证代码质量 | Accepted |
| [ADR-0009](ADR-0009-testing-vitest-playwright-bdd.md) | 用 Vitest 做单体测试，用 Playwright + playwright-bdd 做 E2E 测试 | Accepted |
| [ADR-0010](ADR-0010-monitoring-cloudwatch.md) | 用 CloudWatch 和 pino 做监控和日志 | Accepted |
| [ADR-0011](ADR-0011-data-access-drizzle.md) | 数据访问用 Drizzle ORM | Accepted |
