# Sprint 0 代码审查

## US-007 架构、IaC 和架构图

- 审查范围：4bd0344..38c2cc6；修正后复查 23f2477
- 审查者：两个没有参与实现的 agent，分别负责首次审查和复查
- 结果：critical 0 / major 7（已解决 6）/ minor 10（已解决 8）

| # | 级别 | 位置 | 问题 | 处理 |
| --- | --- | --- | --- | --- |
| 1 | major | infra/lib/monitor-stacks.ts | 外部检查的请求计入告警指标，流量小时会掩盖业务错误 | 已修正（23f2477）：健康检查使用单独的目标组 |
| 2 | major | infra/lib/data-stack.ts、app-stack.ts | 首次创建失败后残留同名资源，重新部署会失败 | 已修正（23f2477）：创建失败时不保留 |
| 3 | major | infra/README.md | 没有创建数据库用户和执行迁移的途径 | 未处理：ADR-0011 已决定在 US-008 中设计；已写入 US-008 的前提和架构文档 |
| 4 | major | infra/lib/app-stack.ts | Fargate 任务没有标签，费用不计入预算 | 已修正（23f2477）：任务继承标签；prod 的预算统计整个账号 |
| 5 | major | infra/lib/monitor-stacks.ts | dev 和 test 没有可用任务时不告警 | 已修正（23f2477）：负载均衡器返回的错误计入比例 |
| 6 | major | infra/test/environment.test.ts | 告警、路由函数和 IAM 权限没有测试 | 已修正（23f2477） |
| 7 | major | infra/test/environment.test.ts | 复查：把第 1 项的修正改坏后，测试仍通过 | 已修正：检查指标、转发规则和服务所用的目标组，并确认改坏后测试失败 |
| 8 | minor | infra/README.md | 首次部署前还不能启用成本标签 | 已修正（23f2477） |
| 9 | minor | infra/lib/config.ts | 正常费用就会触发 40% 的告警 | 已修正：用户决定把第一档改为 600 美元，NFR-OPS-01 已更新 |
| 10 | minor | infra/README.md | 没有写明只部署一个 stack 的参数 | 已修正（23f2477） |
| 11 | minor | infra/README.md | 新账号没有 ECS 服务关联角色时可能失败 | 已修正（23f2477）：写入首次部署前的步骤 |
| 12 | minor | architecture.md | 没有写明内部通信使用 HTTP | 已修正（23f2477）：写入对应表；用户确认长期接受，作为 NFR-SEC-05 的例外 |
| 13 | minor | infra/test/environment.test.ts | 标签和名称测试的范围比名称窄 | 已修正（23f2477）：标签测试明确列出资源类型 |
| 14 | minor | infra/README.md | 复查：没有说明要关闭 stack 的终止保护 | 已修正 |
| 15 | minor | infra/test/environment.test.ts | 复查：IAM 测试漏掉 `*` | 已修正：逐个检查资源 |
| 16 | minor | infra/lib/monitor-stacks.ts | 复查：没有业务请求时，一次 502 也会告警 | 未处理：可以接受，多收一封邮件好于漏报；已写入注释 |
| 17 | minor | infra/lib/monitor-stacks.ts | 复查：502 和 504 在分母中重复计算，比例略偏低 | 未处理：偏差很小，全部失败时仍会告警；已写入注释 |

## US-009 项目骨架和本地检查

- 审查范围：8245664..ceeccbb；修正后复审 070a42a
- 审查者：一个没有参与实现的 agent，负责首次审查和复审
- 结果：critical 0 / major 3（已解决 3）/ minor 10（已解决 9）
- 3b6cd71 中的修正没有再次交给审查者，由测试和实际运行确认

| # | 级别 | 位置 | 问题 | 处理 |
| --- | --- | --- | --- | --- |
| 1 | major | apps/api/src/main.ts | 停止时如果有进行中的请求，响应后连接不关闭，进程不退出 | 已修正（070a42a）：移到 server.ts，加了测试 |
| 2 | major | apps/api/src/infra/logger.ts | pg 和 JSON 解析错误的信息带有用户输入的原文 | 已修正（070a42a），加了测试 |
| 3 | major | apps/web/src/app.tsx | 页面出错时显示路由库自带的英文和错误细节 | 已修正（070a42a）：三种语言的出错提示，加了测试 |
| 4 | minor | apps/api/src/app.ts | 输入有误时也返回 500 | 未处理：还没有接收输入的接口；已写入 architecture.md，由第一个接收输入的 Story 处理 |
| 5 | minor | e2e/playwright.config.ts | 全部浏览器中没有手机尺寸 | 已修正（070a42a） |
| 6 | minor | apps/web/vite.config.ts | 仓库路径含空格时前端无法构建 | 已修正（070a42a） |
| 7 | minor | apps/web/src/ | 主要按钮在手机上低于 44 px | 已修正（070a42a） |
| 8 | minor | eslint.config.js | app.ts 和 main.ts 不受「只有 infra 使用 Drizzle」的限制 | 已修正（070a42a） |
| 9 | minor | apps/api/src/main.ts | 复审：数据库查询卡住时，到时限也不退出 | 已修正（3b6cd71）：25 秒后退出，用卡住的查询实际确认 |
| 10 | minor | apps/api/src/server.ts | 复审：停止期间的新请求可能撞上正在关闭的连接 | 已修正（3b6cd71）：响应加上 Connection: close，加了测试 |
| 11 | minor | apps/web/src/components/page-error.tsx | 复审：网址带 # 时不会重新加载 | 已修正（3b6cd71），加了测试 |
| 12 | minor | apps/api/src/main.ts | 复审：停止期间收到第二个信号时抛出异常 | 已修正（3b6cd71）：立即退出，实际确认 |
| 13 | minor | README.md | 复审：没有写明其他浏览器的安装方法 | 已修正（3b6cd71） |
