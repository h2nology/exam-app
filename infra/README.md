# infra

用 AWS CDK 定义的基础设施。架构说明见 [architecture.md](../scrum/tech/architecture/architecture.md)。

## 检查（不需要 AWS 账号，不改变云上的任何内容）

先在仓库根目录执行 `pnpm install`。

```bash
cd infra
pnpm typecheck
pnpm test
pnpm synth
```

## 部署

dev 和 test 必须先经过 scrumkit 的云变更审批；prod 由用户在自己的终端中执行。CI/CD 不部署基础设施。

每次只部署一个 stack，并加上 `--exclusively`。不加时，CDK 会把它依赖的 stack 一起部署，其中可能有尚未审批的变更。

按以下顺序部署：

| 顺序 | Stack                        | 内容                               | 部署时传入的参数                      |
| ---- | ---------------------------- | ---------------------------------- | ------------------------------------- |
| 1    | `exam-<env>-iam`             | 全部 IAM 角色                      | 无                                    |
| 2    | `exam-<env>-network`         | VPC、子网、NAT、安全组             | `CloudFrontPrefixListId`              |
| 3    | `exam-<env>-data`            | Aurora、Cognito 用户池、ECR        | 无                                    |
| 4    | `exam-<env>-app`             | CloudFront、S3、ALB、ECS、登录页面 | `ApiImageTag`，ECR 中必须已有这个镜像 |
| 5    | `exam-<env>-monitor`         | 告警和预算                         | `AlertEmail`                          |
| 6    | `exam-prod-external-monitor` | 外部检查（us-east-1，只有 prod）   | `SiteHost`、`AlertEmail`              |

### 首次部署前

1. 在 `lib/config.ts` 中填写账号 ID，并确认 `ap-northeast-1a` 和 `ap-northeast-1c` 都不是 `apne1-az3`。
2. 对每个账号和区域执行一次 CDK 的 bootstrap，同样需要审批。prod 还需要 us-east-1。
3. 确认账号中已有 ECS 的服务关联角色 `AWSServiceRoleForECS`。没有时先创建，同样需要审批；否则首次创建 ECS 服务可能失败。

### 首次部署后

1. 创建 API 使用的数据库用户并授予 `rds_iam`，再执行数据库迁移。做法在 US-008 中设计；完成之前，API 不能登录数据库。
2. dev 和 test 所在的账号：标签用到资源上之后，最长 24 小时才会出现在账单设置中。出现后启用成本分配标签 `Environment`，否则预算告警统计不到费用。
3. 确认收到告警订阅的邮件，并点击其中的确认链接。

### 首次部署失败时

CloudFormation 会回滚并删除刚创建的资源。dev 可以直接重新部署；test 和 prod 需要先清理，每一步都要审批：

1. 确认残留的资源中没有数据。
2. 数据库、用户池和负载均衡器开启了删除保护，回滚时可能删不掉。关闭它们的删除保护。
3. 关闭这个 stack 的终止保护，再删除失败的 stack。
4. 重新部署。

残留的资源会继续收费，应尽快处理。
