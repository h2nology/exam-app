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
