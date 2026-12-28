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

| 顺序 | Stack                        | 内容                                 | 部署时传入的参数                   |
| ---- | ---------------------------- | ------------------------------------ | ---------------------------------- |
| 1    | `exam-<env>-iam`             | 全部 IAM 角色，GitHub 的 OIDC 提供商 | `GitHubRepository`                 |
| 2    | `exam-<env>-network`         | VPC、子网、NAT、安全组               | `CloudFrontPrefixListId`           |
| 3    | `exam-<env>-data`            | Aurora、Cognito 用户池、ECR          | 无                                 |
| 4    | `exam-<env>-app`             | CloudFront、S3、ALB、ECS、登录页面   | 无。首次部署前要先准备镜像，见下文 |
| 5    | `exam-<env>-monitor`         | 告警和预算                           | `AlertEmail`                       |
| 6    | `exam-prod-external-monitor` | 外部检查（us-east-1，只有 prod）     | `SiteHost`、`AlertEmail`           |

### 首次部署前

1. 在 `lib/config.ts` 中填写账号 ID，并确认 `ap-northeast-1a` 和 `ap-northeast-1c` 都不是 `apne1-az3`。
2. 对每个账号和区域执行一次 CDK 的 bootstrap，同样需要审批。prod 还需要 us-east-1。
3. 确认账号中已有 ECS 的服务关联角色 `AWSServiceRoleForECS`。没有时先创建，同样需要审批；否则首次创建 ECS 服务可能失败。

`GitHubRepository` 的格式是 `owner@owner-id/repository@repository-id`。用下面的命令取得：

```bash
gh api repos/<owner>/<repository> --jq '"\(.owner.login)@\(.owner.id)/\(.name)@\(.id)"'
```

test 使用 dev 创建的 OIDC 提供商，所以 dev 的 `iam` 要先于 test 部署。

部署 `iam` 之前，先检查账号中已有的资源（只读取）：

```bash
aws iam list-open-id-connect-providers
aws ecr describe-repositories --query "repositories[?starts_with(repositoryName, 'exam-')].repositoryName"
aws iam list-roles --query "Roles[?starts_with(RoleName, 'exam-')].RoleName"
```

- 已有 `token.actions.githubusercontent.com` 时，把 `lib/config.ts` 的 `createsGitHubProvider` 改为 `false`，并确认它的 audience 包含 `sts.amazonaws.com`。每个账号只能有一个。删除 `iam` stack 时会保留它，所以重新创建之前也要这样处理。
- 已有 `exam-<env>-` 开头的资源时，先停下来确认它们属于哪个项目。名称相同会部署失败，本项目的角色也会有权修改它们。

### 首次部署 `app` 之前

`app` 从参数 `exam-<env>-api-image-tag` 读取镜像版本。它不由 IaC 创建，所以先准备镜像和参数，同样需要审批：

1. 构建 ARM64 镜像，用提交 ID 作为标签，推送到 `exam-<env>-api`。
2. 创建参数，值是这个标签：

   ```bash
   aws ssm put-parameter --name exam-<env>-api-image-tag --type String --value <标签> \
     --tags Key=Project,Value=exam Key=Environment,Value=<env>
   ```

之后由发布流程更新，不要手动修改。部署 `app` 时不能有正在运行的发布。

### 首次部署后

1. 创建数据库用户，见下一节。完成之前，API 和迁移任务都不能登录数据库。
2. dev 和 test 所在的账号：标签用到资源上之后，最长 24 小时才会出现在账单设置中。出现后启用成本分配标签 `Environment`，否则预算告警统计不到费用。
3. 确认收到告警订阅的邮件，并点击其中的确认链接。

### 创建数据库用户

用 RDS Data API 执行，不需要进入 VPC。它会改变数据库，同样需要审批。把 `<env>` 换成环境名，每条语句执行一次：

```bash
aws rds-data execute-statement --resource-arn <集群的 ARN> --secret-arn <主密码的 ARN> --database exam --sql "<语句>"
```

```sql
CREATE ROLE exam_<env>_migrator LOGIN;
CREATE ROLE exam_<env>_app LOGIN;
GRANT CREATE ON DATABASE exam TO exam_<env>_migrator;
GRANT USAGE, CREATE ON SCHEMA public TO exam_<env>_migrator;
GRANT USAGE ON SCHEMA public TO exam_<env>_app;
GRANT rds_iam TO exam_<env>_migrator;
GRANT rds_iam TO exam_<env>_app;
```

dev 和 test 的数据库暂停时，第一次调用可能失败，等恢复之后重试。

`GRANT rds_iam` 放在最后，并在每条之后执行一次 `SELECT 1`。主用户创建了这两个用户，会自动成为它们的成员；在普通的 PostgreSQL 17 上模拟时，主用户因此间接属于 `rds_iam`，不能再用密码登录。Aurora 是否也这样还没有确认。`SELECT 1` 失败时停下来，不要在 test 和 prod 上继续。

API 对各个表的权限由迁移程序设置。

### 首次部署失败时

CloudFormation 会回滚并删除刚创建的资源。dev 可以直接重新部署；test 和 prod 需要先清理，每一步都要审批：

1. 确认残留的资源中没有数据。
2. 数据库、用户池和负载均衡器开启了删除保护，回滚时可能删不掉。关闭它们的删除保护。
3. 关闭这个 stack 的终止保护，再删除失败的 stack。
4. 重新部署。

残留的资源会继续收费，应尽快处理。
