# exam-app

AWS 认证的刷题和模拟考试 Web 应用。目标见 [Product Goal](scrum/product/goal.md)，设计见 [architecture.md](scrum/tech/architecture/architecture.md)。

## 准备

- Node.js 26（使用 nvm 时执行 `nvm install`，版本写在 `.nvmrc`）
- pnpm 12
- Docker，用来运行本地的数据库和 E2E 测试

## 在本地启动

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm dev
```

打开 http://localhost:5173 ，显示「服务正常」就表示启动成功。`pnpm dev` 会启动数据库、API（8080）和前端（5173），修改代码后自动生效。

5432、8080 或 5173 端口已被其他程序占用时会启动失败。

停止数据库用 `docker compose stop`；要删除本地数据，用 `docker compose down --volumes`。

## 检查

| 命令                | 内容                                                  |
| ------------------- | ----------------------------------------------------- |
| `pnpm check`        | 同时运行下面五项。合并之前必须全部通过                |
| `pnpm lint`         | 静态检查，包括后端各层的依赖方向                      |
| `pnpm format:check` | 格式检查。用 `pnpm format` 自动修正                   |
| `pnpm typecheck`    | 类型检查，并确认前端的类型与 `openapi.yaml` 一致      |
| `pnpm test`         | 单体测试。行、分支、函数、语句的覆盖率低于 80% 时失败 |
| `pnpm build`        | 构建 API 和前端，合成三个环境的 CDK 模板              |

单体测试需要 Docker：访问数据库的部分使用真实的 PostgreSQL 17，首次运行时自动启动。

## E2E 测试

场景在 `scrum/backlog/features/`，步骤在 `e2e/steps/`。首次运行前安装浏览器：

```bash
pnpm --filter @exam/e2e exec playwright install chromium   # 运行全部浏览器时，再加上 firefox webkit
```

| 目的                     | 命令                              |
| ------------------------ | --------------------------------- |
| 运行全部                 | `pnpm e2e`                        |
| 只运行一个 Story         | `pnpm e2e --grep @US-009`         |
| 运行三种浏览器和手机尺寸 | `E2E_ALL_BROWSERS=1 pnpm e2e`     |
| 测试已部署的环境         | `E2E_BASE_URL=https://… pnpm e2e` |

还没有开始实现的 Story 不参与运行，以 `scrum/backlog/backlog.json` 中的状态为准。

默认由测试自己启动一套环境：构建正式的 API 镜像，启动空的数据库，并运行构建后的前端，结束后删除。结果写入 `e2e/test-results/results.json`，失败时保存截图和 trace。

以下内容与云上不同，只能在 dev 环境中验证：

- CloudFront 的路由和缓存。内容安全策略与云上相同
- 数据库的 IAM 登录和加密连接。本地用密码，不加密
- Cognito 的登录

## 修改 API 时

先改 `scrum/tech/api/openapi.yaml`，再生成前端的类型：

```bash
pnpm --filter @exam/web generate:api
```

## 目录

| 目录               | 内容                                                   |
| ------------------ | ------------------------------------------------------ |
| `apps/web`         | 前端（React）                                          |
| `apps/api`         | 后端（Hono）                                           |
| `e2e`              | E2E 测试                                               |
| `infra`            | [CDK](infra/README.md)                                 |
| `design-workbench` | [设计工作台](design-workbench/README.md)，不是产品代码 |
| `scrum`            | 需求、设计和过程记录                                   |
