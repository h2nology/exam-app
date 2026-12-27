# ADR-0006: 数据库用 Aurora Serverless v2（PostgreSQL）

- 状态：Accepted
- 日期：2026-12-27

## 背景

需要保存多语言题目、作答记录和成绩。用户在 2026-12-27 指定使用 Aurora Serverless v2。

- 每月 1,000 美元以内（NFR-OPS-01）
- 题目 1,000 道 × 3 种语言，作答每年 100 万条（NFR-PERF-05）
- 每日备份，保留 7 天（NFR-OPS-06）；数据在东京（NFR-REG-03）
- 增加语言时不改动数据结构（goal.md）

## 决定

使用 **Aurora Serverless v2，PostgreSQL 17 兼容版**，建在东京区域的 VPC 内，只允许应用通过私有地址访问。

- **prod**：最小容量 0.5 ACU，不自动暂停，避免用户等待恢复。
- **dev、test**：最小容量 0 ACU，空闲后自动暂停。只要有连接就不会暂停，所以应用空闲时要释放连接，这两个环境也不使用 RDS Proxy。
- **题目的翻译**：各语言内容放在单独的表中，增加语言只需增加行。
- **备份**：自动备份保留 7 天。
- **本地开发和测试**：使用 PostgreSQL 17 容器（`public.ecr.aws/docker/library/postgres:17`）。

选择 17 而不是更新的 18，因为 18 在 Aurora 上推出只有半年；17 的标准支持到 2030-02-28。最大容量和是否增加只读副本在 US-007 中决定。

## 考虑过的方案

评分前排除：无（预算提高后，常驻的 RDS 也不再超出上限）

权重：与 selection-criteria.md 相同。

| 标准（权重） | Aurora Serverless v2 | DynamoDB | RDS PostgreSQL | Aurora DSQL |
| --- | --- | --- | --- | --- |
| C1 与项目的匹配度（25） | 5：SQL 便于查找、统计和保证数据完整，容量自动调整 | 4：题目适合文档结构；关键字查找要读取整个题库 | 4：同样能用 SQL，但单可用区故障时恢复较慢 | 4：SQL 便于查找和统计，支持外键 |
| C2 团队熟悉度（20） | 3：用户指定；SQL 常见，熟练程度未确认 | 3：按访问方式设计表需要学习 | 3：SQL 常见，熟练程度未确认 | 3：SQL 常见，但有特有的限制 |
| C3 可扩展性（5） | 5：自动调整容量，可以增加只读副本 | 5：自动扩容，远超预期规模 | 3：要手动调整实例大小 | 5：自动扩容，远超预期规模 |
| C4 可维护性（15） | 4：服务成熟，小版本自动升级，大版本要自己安排 | 5：不需要升级版本 | 4：服务成熟，大版本要自己安排 | 3：较新的服务，与 PostgreSQL 有差异，本地难以完全重现 |
| C5 成本（20） | 3：每 ACU 小时 0.15 美元，prod 每月至少约 55 美元；dev、test 空闲时可暂停 | 5：预计每月不到 1 美元 | 4：db.t4g.micro 每月约 18 美元，但不能自动暂停 | 4：有免费额度，但实际用量难以预估 |
| C6 安全（10） | 4：默认加密，放在私有网络内，但要管理数据库密码 | 4：默认加密，用 IAM 控制访问，没有数据库密码 | 4：默认加密，放在私有网络内，但要管理数据库密码 | 4：默认加密，用 IAM 认证 |
| C7 与其他选择的配合（5） | 4：与 Fargate 同在 VPC 内，CDK 支持完善 | 5：不需要放进 VPC，CDK 支持完善 | 4：与 Fargate 同在 VPC 内，CDK 支持完善 | 4：不需要 VPC，但 CDK 的高级构造较少 |
| **加权总分** | **3.90** | **4.25** | **3.75** | **3.70** |

## 理由

按评分，DynamoDB 最高，主要赢在费用和运维。**采用 Aurora Serverless v2 是用户的选择**，也有实际的好处：管理员查找题目（US-029）、各领域得分（US-026）和历史趋势（US-034）都能直接用 SQL 实现，外键能保证数据完整，本地也能用标准的 PostgreSQL 测试。

## 放弃了什么

- **固定费用**：prod 每月至少约 55 美元，存储、读写和备份另计。
- **恢复等待**：dev、test 暂停后，首次访问通常要等约 15 秒，暂停超过 24 小时后可能要 30 秒以上，所以连接超时要设得足够长。
- **运维工作**：要管理表结构迁移、连接数、数据库密码和大版本升级。
- **自动暂停可能失效**：有连接未释放时，dev、test 也会持续收费，用费用告警发现（NFR-OPS-01）。

## 依据的资料（2026-12-27 查阅）

- 东京价格：https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/（Serverless v2 标准配置每 ACU 小时 0.15 美元；db.t4g.micro 单可用区每小时 0.025 美元）
- 自动暂停：https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html
- 版本支持期：https://docs.aws.amazon.com/AmazonRDS/latest/AuroraPostgreSQLReleaseNotes/aurorapostgresql-release-calendar.html
