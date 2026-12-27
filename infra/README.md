# infra

用 AWS CDK 定义的基础设施。架构说明见 [architecture.md](../scrum/tech/architecture/architecture.md)。

## 检查（不需要 AWS 账号，不改变云上的任何内容）

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm synth
```

## 部署

dev 和 test 必须先经过 scrumkit 的云变更审批；prod 由用户在自己的终端中执行。CI/CD 不部署基础设施。

每次只部署一个 stack，按以下顺序：

| 顺序 | Stack | 内容 | 部署时传入的参数 |
| --- | --- | --- | --- |
| 1 | `exam-<env>-iam` | 全部 IAM 角色 | 无 |
| 2 | `exam-<env>-network` | VPC、子网、NAT、安全组 | `CloudFrontPrefixListId` |
| 3 | `exam-<env>-data` | Aurora、Cognito 用户池、ECR | 无 |
| 4 | `exam-<env>-app` | CloudFront、S3、ALB、ECS、登录页面 | `ApiImageTag`，ECR 中必须已有这个镜像 |
| 5 | `exam-<env>-monitor` | 告警和预算 | `AlertEmail` |
| 6 | `exam-prod-external-monitor` | 外部检查（us-east-1，只有 prod） | `SiteHost`、`AlertEmail` |

首次部署前：

1. 在 `lib/config.ts` 中填写账号 ID，并确认 `ap-northeast-1a` 和 `ap-northeast-1c` 都不是 `apne1-az3`。
2. 对每个账号和区域执行一次 CDK 的 bootstrap，同样需要审批。prod 还需要 us-east-1。
3. 在账单设置中启用成本分配标签 `Environment`，否则预算告警统计不到费用。
