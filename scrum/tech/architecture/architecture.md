# 架构

本文说明系统的组成、部署方式和代码结构。部署图根据 `infra/` 中 CDK 合成的模板绘制；两者不一致时，先改 CDK，再改图。

**目前还没有在云上创建任何资源。**

## 系统上下文

```mermaid
flowchart LR
  examinee([考生]) -->|刷题、模拟考试| app[exam-app]
  admin([题库管理员]) -->|录入和发布题目| app
  app -->|登录和注册| cognito[Amazon Cognito]
  cognito -->|验证邮件| examinee
  app -->|告警邮件| operator([运维者])
```

- 考生和题库管理员都用浏览器访问，运维者由开发者本人担任。
- 运行时除 AWS 的服务外，不连接任何外部系统。发布由 GitHub Actions 执行，见 [cicd.md](../cicd.md)。

## 组件

```mermaid
flowchart LR
  browser([浏览器]) -->|HTTPS| cdn[CloudFront]
  cdn -->|页面文件| web[前端 SPA / S3]
  cdn -->|/api/*| api[API / Hono]
  browser -->|登录页面| cognito[Cognito 托管页面]
  api -->|换取和验证令牌| cognito
  api -->|IAM 登录 + TLS| db[(Aurora PostgreSQL)]
```

| 组件 | 职责 | 对应的需求 |
| --- | --- | --- |
| 前端 SPA | 显示界面，切换语言，计时显示 | 平台目标、多语言对照 |
| API | 权限校验、组卷、判分、题库管理、登录流程。不保存状态，可以增加数量 | NFR-SEC-04、NFR-SEC-07 |
| Aurora | 题目、作答、成绩和审计日志 | NFR-PERF-05、NFR-OPS-05 |
| Cognito | 保管账号和密码，验证邮箱，多因素认证 | NFR-SEC-01、NFR-SEC-02 |
| CloudFront | 唯一的公网入口，提供 HTTPS，缓存页面文件 | NFR-PERF-03、NFR-SEC-05 |

前端和 API 使用同一个网址，不需要跨域设置。没有队列、缓存服务和批处理，因为目前的规模不需要。

## 部署图

prod 环境：

```cloud
provider: aws
title: prod（东京 ap-northeast-1）
direction: right
nodes:
  - { id: users, type: users, label: 考生和管理员 }
  - { id: github, type: external, label: GitHub Actions, note: 发布应用 }
  - type: cloud
    children:
      - { id: cf, type: cloudfront, note: 唯一的公网入口 }
      - { id: r53, type: route53, label: 外部健康检查, note: 每 30 秒 }
      - type: region
        label: 东京（ap-northeast-1）
        children:
          - { id: cognito, type: cognito, note: 考生池和管理员池 }
          - { id: web, type: s3-bucket, label: 前端文件 }
          - { id: ecr, type: ecr, label: API 镜像 }
          - { id: tag, type: parameter-store, label: 镜像版本 }
          - { id: cw, type: cloudwatch, label: 日志和告警 }
          - { id: secret, type: secrets-manager, label: 数据库主密码, note: 由 RDS 保管 }
          - type: vpc
            label: VPC 10.30.0.0/16
            children:
              - { id: igw, type: internet-gateway }
              - { id: alb, type: alb, label: 内部 ALB, note: 两个可用区 }
              - type: az
                label: ap-northeast-1a
                children:
                  - type: public-subnet
                    label: 公有子网 10.30.0.0/24
                    children:
                      - { id: nat-a, type: nat-gateway }
                  - type: private-subnet
                    label: 应用子网 10.30.16.0/20
                    children:
                      - { id: api-a, type: fargate, label: API 任务, note: 0.5 vCPU / 1 GB }
                      - { id: migrate, type: fargate, label: 迁移任务, note: 只在发布时运行一次 }
                  - type: private-subnet
                    label: 数据子网（隔离）10.30.48.0/24
                    children:
                      - { id: db-a, type: aurora-instance, label: Aurora 主实例, note: 0.5～4 ACU }
              - type: az
                label: ap-northeast-1c
                children:
                  - type: public-subnet
                    label: 公有子网 10.30.1.0/24
                    children:
                      - { id: nat-c, type: nat-gateway }
                  - type: private-subnet
                    label: 应用子网 10.30.32.0/20
                    children:
                      - { id: api-c, type: fargate, label: API 任务, note: 0.5 vCPU / 1 GB }
                  - type: private-subnet
                    label: 数据子网（隔离）10.30.49.0/24
                    children:
                      - { id: db-c, type: aurora-instance, label: Aurora 备用实例, note: 自动切换 }
              - { id: vpce, type: vpc-endpoint, label: S3 端点, note: Gateway（免费） }
edges:
  - { from: users, to: cf, label: HTTPS }
  - { from: r53, to: cf, style: dashed }
  - { from: cf, to: web, label: 页面文件 }
  - { from: cf, to: alb, label: VPC origin }
  - { from: alb, to: [api-a, api-c], label: HTTP 8080 }
  - { from: [api-a, api-c], to: db-a, label: TLS 5432 }
  - { from: migrate, to: db-a, style: dashed }
  - { from: github, to: ecr, label: 推送镜像, style: dashed }
  - { from: github, to: tag, label: 记录版本, style: dashed }
  - { from: github, to: web, label: 上传, style: dashed }
  - { from: github, to: [migrate, api-a], label: 运行和更新, style: dashed }
  - { from: [api-a, api-c], to: vpce, label: 下载镜像, style: dashed }
  - { from: api-a, to: nat-a, style: dashed }
  - { from: api-c, to: nat-c, style: dashed }
  - { from: [nat-a, nat-c], to: igw, style: dashed }
  - { from: igw, to: cognito, label: HTTPS, style: dashed }
```

- ALB 没有公网地址，只接受 CloudFront 通过 VPC origin 发来的请求。
- API 任务经 NAT 访问 Cognito、ECR 和 CloudWatch Logs。ECR 的镜像内容保存在 S3，经免费的网关端点下载。
- VPC 必须有互联网网关才能使用 VPC origin，NAT 也需要它。
- `/api/health` 使用单独的目标组。外部检查约每 2 秒访问一次，与业务请求分开统计，才不会拉低 5xx 比例和延迟。
- 迁移任务与 API 使用同一个镜像和安全组，但角色和数据库用户不同，下载镜像和写日志的方式也与 API 相同。它可能在任一可用区运行，图中只画一处。
- 正在运行的镜像版本保存在 SSM 参数 `exam-<env>-api-image-tag` 中，由发布流程更新，部署 IaC 时读取。GitHub Actions 通过 AWS 的 API 发布，不进入 VPC。
- 外部健康检查和它的告警在 us-east-1，因为 Route 53 的指标只在那里提供。

### 环境之间的差异

| 项目 | dev | test | prod |
| --- | --- | --- | --- |
| AWS 账号 | 与 test 共用 | 与 dev 共用 | 单独 |
| GitHub 的 OIDC 提供商（每个账号一个） | 由 dev 创建 | 使用 dev 创建的 | 有 |
| VPC | 10.10.0.0/16 | 10.20.0.0/16 | 10.30.0.0/16 |
| API 任务 | 1 个，0.25 vCPU / 0.5 GB | 同 dev | 2～4 个，0.5 vCPU / 1 GB |
| 运行时间（东京） | 8:00～24:00 | 8:00～24:00 | 24 小时 |
| NAT | 1 个 | 1 个 | 每个可用区 1 个 |
| Aurora | 1 个实例，0～2 ACU，自动暂停 | 1 个实例，0～4 ACU，自动暂停 | 2 个实例，0.5～4 ACU |
| 备份保留 | 1 天 | 1 天 | 7 天 |
| 删除保护 | 无 | 有 | 有 |
| VPC Flow Logs | 无 | 无 | 有，保留 90 天 |
| 外部监控 | 无 | 无 | 有 |
| 没有正常任务时的告警 | 无。有人访问时由 5xx 告警发现 | 同 dev | 有 |
| 预算统计范围 | 带 `Environment` 标签的费用 | 同 dev | 整个账号 |

dev 和 test 只有一个 NAT，是与 prod 的已知差异。

### 子网

三个环境的划分方式相同，`x` 在 dev、test、prod 中分别是 10、20、30。

| 子网 | ap-northeast-1a | ap-northeast-1c | 通往互联网 |
| --- | --- | --- | --- |
| 公有 | 10.x.0.0/24 | 10.x.1.0/24 | 互联网网关 |
| 应用 | 10.x.16.0/20 | 10.x.32.0/20 | NAT |
| 数据 | 10.x.48.0/24 | 10.x.49.0/24 | 无 |

### 安全组

| 来源 | 目标 | 端口 | 用途 |
| --- | --- | --- | --- |
| CloudFront 的托管前缀列表 | `alb` | 80 | VPC origin 的请求 |
| `alb` | `app` | 8080 | 转发到 API，健康检查 |
| `app` | `db` | 5432 | 访问 Aurora |
| `app` | 任意 | 443 | 访问 Cognito、ECR 和 CloudWatch Logs。它们没有固定地址，所以不限制目标 |

`db` 没有出站规则。没有任何安全组允许 `0.0.0.0/0` 入站。

### 每月费用估算

按东京区域的公开价格粗略估算，单位为美元，不含税。假设流量很小，每月 730 小时。

| 项目 | dev | test | prod |
| --- | --- | --- | --- |
| Fargate | 6 | 6 | 36 |
| ALB | 18 | 18 | 19 |
| NAT 和公网 IPv4 | 50 | 50 | 98 |
| Aurora | 9～37 | 9～37 | 111 |
| 日志、告警、镜像、密钥等 | 3 | 3 | 8 |
| **合计** | **86～114** | **86～114** | **约 272** |

**三个环境合计约 440～500 美元**，在 1,000 美元的预算内。dev 和 test 的 Aurora 费用取决于每天使用多久，表中按 4～16 小时计算。Cognito 在每月 1 万活跃用户以内免费。未核实 VPC origin 是否另外收费。

## 主要场景

### 登录

```mermaid
sequenceDiagram
  actor U as 用户
  participant W as 前端
  participant A as API
  participant C as Cognito
  U->>W: 点击登录
  W->>A: GET /api/auth/examinee/login?lang=ja
  A-->>U: 跳转到托管页面（带 PKCE 和 state）
  U->>C: 输入邮箱和密码
  C-->>A: 带授权码跳回 callback
  A->>C: 用授权码换取令牌
  A-->>W: 写入 HttpOnly Cookie，跳转到首页
```

管理员使用 `/api/auth/admin/*` 和单独的用户池，必须再输入身份验证器 App 的验证码。访问令牌 1 小时过期，API 用 Cookie 中的刷新令牌自动续期。

### 练习一道题

```mermaid
sequenceDiagram
  actor U as 考生
  participant W as 前端
  participant A as API
  participant D as Aurora
  W->>A: 取下一题
  A->>D: 读取题目
  A-->>W: 题干和选项（不含答案）
  U->>W: 切换语言
  W-->>U: 显示另一种语言，已选的答案不变
  U->>W: 提交答案
  W->>A: 提交所选的选项
  A->>D: 判分并保存作答
  A-->>W: 对错、正确答案和解析
```

题目的三种语言如何返回，在 API 设计时决定。

### 模拟考试和自动交卷

```mermaid
sequenceDiagram
  actor U as 考生
  participant W as 前端
  participant A as API
  participant D as Aurora
  U->>W: 开始考试
  W->>A: 开始考试
  A->>D: 组卷，保存结束时间
  A-->>W: 试题（不含答案）和结束时间
  loop 每答一题
    W->>A: 保存答案
    A->>D: 未到结束时间才保存
  end
  alt 手动交卷，或前端倒计时结束
    W->>A: 交卷
  else 页面已关闭
    U->>W: 之后再次打开
    W->>A: 查询考试
  end
  A->>D: 判分并保存成绩
  A-->>W: 成绩和解析
```

结束时间以服务器为准。页面关闭时不需要定时任务：到时后不再接受答案，下次查询时再用已保存的答案判分。需要在到时后立即通知考生时，再增加定时处理。

## 代码结构

```text
apps/
  web/                    前端
    src/
      routes/             页面（TanStack Router 按文件生成路由）
      features/           各功能的组件和数据获取
      components/ui/      shadcn/ui 的组件
      i18n/               中、日、英的界面文字
      styles/             主题（fresh）
    tests/                结构与 src/ 对应
  api/                    后端
    src/
      routes/             接口：校验输入和权限，转换响应
      usecases/           流程：开始考试、提交答案、发布题目
      domain/             规则：判分、组卷、考试时间
      infra/              数据库、Cognito、日志
    tests/                结构与 src/ 对应
e2e/                      Gherkin 场景的 E2E 测试
infra/                    CDK，测试在 infra/test/
design-workbench/         设计工作台，不是产品代码
scrum/                    需求、设计和过程记录
```

`usecases/` 和 `domain/` 在第一个需要它们的 Story 中创建，依赖规则已写在 `eslint.config.js` 中。

### 依赖规则

```mermaid
flowchart LR
  routes --> usecases --> domain
  infra -->|实现 usecases 定义的接口| usecases
  infra --> domain
```

- 业务规则只写在 `domain`，它不依赖其他层，也不依赖外部库。
- `usecases` 不直接使用 Hono 和 Drizzle；只有 `infra` 使用 Drizzle 和 AWS SDK。
- 前端不引用后端的源代码，共用的类型从 `scrum/tech/api/openapi.yaml` 生成。

依据的官方文档：[Hono](https://hono.dev/docs/guides/best-practices)、[Vitest](https://vitest.dev/config/include)、[shadcn/ui](https://ui.shadcn.com/docs/monorepo)、[pnpm](https://pnpm.io/workspaces)、[React](https://react.dev/learn/build-a-react-app-from-scratch)。它们都没有规定整体结构，选择的理由见 [ADR-0015](../adr/ADR-0015-code-structure.md)。

## 共通处理

| 项目 | 做法 |
| --- | --- |
| 认证 | API 中间件验证 Cookie 中的令牌，默认拒绝未登录的请求；不需要登录的接口单独列出 |
| 授权 | 角色取自令牌所属的用户池；个人数据的查询必须带上当前用户的 ID |
| 错误 | API 返回错误代码和请求 ID，由前端查找对应语言的文字（宪法 R-003） |
| 日志 | pino 输出 JSON，含请求 ID 和内部用户 ID，遮盖敏感字段（宪法 R-002），保留 90 天 |
| 审计日志 | 写入数据库的单独的表，与被记录的操作在同一事务中，保留 1 年 |
| 请求频率限制 | API 按用户限制。计数放在各任务的内存中，因此实际上限会随任务数量放大 |
| 设置 | 用环境变量传入，启动时用 Zod 检查，缺少时拒绝启动 |
| 发布权限 | 每个环境有自己的角色 `exam-<env>-deploy`，由 GitHub Actions 通过 OIDC 使用，只能发布应用 |
| 密钥 | API 不需要任何密钥：数据库用 IAM 登录，Cognito 用 PKCE。数据库主密码由 RDS 保管，只供管理使用 |
| 多语言 | 界面文字放在前端的资源文件中，题目的各语言版本放在数据库中 |

## 非功能需求的对应

| NFR | 做法 |
| --- | --- |
| AVL-01、AVL-02 可用率和恢复 | prod 的任务、NAT 和数据库都在两个可用区，故障时自动切换 |
| AVL-03、OPS-06 备份 | Aurora 自动备份，prod 保留 7 天，可以恢复到任意时间点 |
| PERF-02、PERF-06 扩容 | CPU 达到 60% 时扩容，最多 4 个任务；Aurora 最多 4 ACU |
| PERF-03 页面显示 | CloudFront 分发页面文件；前端把 LCP 发给 API 记录 |
| PERF-04 API 响应 | prod 的数据库不暂停；p95 和 p99 超过目标时告警 |
| OPS-01 费用 | 每个环境一项预算，合计 1,000 美元，达到 60%、80%、100% 时发邮件（合计 600、800、1,000 美元） |
| OPS-02 告警 | 所有环境：5xx 比例、延迟和数据库容量。prod 另有任务健康告警和外部监控。在 dev 验证时，停止任务后访问网站，确认收到 5xx 告警 |
| OPS-07 发布 | 先启动新任务再停止旧任务，失败时自动回退。见 [cicd.md](../cicd.md) |
| SEC-01～SEC-03 登录 | 两个 Cognito 用户池，管理员强制多因素认证，有效期分别为 30 天和 12 小时 |
| SEC-05 加密 | 存储全部加密；数据库强制 TLS。CloudFront 到 ALB 再到 API 使用 HTTP，是用户确认的例外。**有域名之前，CloudFront 的最低版本是 TLS 1.0，未满足要求** |
| SEC-07 防止抓取 | API 不缓存，必须登录，按用户限制频率 |
| REG-03 数据在日本 | 用户数据、日志和备份都在东京；us-east-1 只有健康检查和告警 |

## 操作记录

使用 AWS 默认开启的 CloudTrail 事件历史，可以查看最近 90 天的管理操作。需要更长时间时，再创建单独的记录。

## 对后续 Story 的要求

- **US-011**：按 `infra/README.md` 创建数据库用户，并确认创建之后 `exam_master` 仍能用密码登录。部署前先检查账号中是否已有同名资源和 GitHub 的 OIDC 提供商。
- **US-012**：编写迁移程序 `apps/api/src/migrate.ts`。除了执行迁移，它还要以自己的身份设置默认权限，让 `DB_APP_USER` 能读写新建的表，但不能修改表结构。日志不能包含数据库错误中的数据（宪法 R-002）。回退时跳过 CI 之后，确认后面的 job 仍会运行，并实际演练一次。
- **第一个接收输入的 Story**：输入有误时返回 4xx 和对应的错误代码。目前所有异常都返回 500，会计入 5xx 告警。

## 上线前必须完成

1. **准备域名和证书**：否则不满足 TLS 1.2 的要求（NFR-SEC-05）。
2. **改用 Amazon SES 发送邮件**：Cognito 自带的邮件功能每个账号每天约只能发 50 封。
3. **演练恢复**：从备份恢复一次并计时（NFR-OPS-06）。

相关决定：[ADR-0012](../adr/ADR-0012-network-redundancy.md) 网络和冗余、[ADR-0013](../adr/ADR-0013-environments-accounts.md) 账号、[ADR-0014](../adr/ADR-0014-login-design.md) 登录、[ADR-0015](../adr/ADR-0015-code-structure.md) 代码结构、[ADR-0016](../adr/ADR-0016-external-monitoring.md) 外部监控、[ADR-0017](../adr/ADR-0017-github-actions.md) CI/CD、[ADR-0018](../adr/ADR-0018-rolling-release.md) 发布和迁移。
