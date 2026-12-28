import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';
import type { EnvConfig } from './config.ts';
import { dbMigrator, dbUser, imageTagParameter, name } from './naming.ts';

const GITHUB_OIDC = 'token.actions.githubusercontent.com';

/** 一个环境的全部 IAM 资源。其他 stack 只按名称引用这里的角色 */
export class IamStack extends cdk.Stack {
  constructor(scope: Construct, id: string, cfg: EnvConfig, props: cdk.StackProps) {
    super(scope, id, props);

    const arn = (service: string, resource: string) =>
      `arn:aws:${service}:${this.region}:${this.account}:${resource}`;
    const logStreams = (group: string) => arn('logs', `log-group:${group}:*`);

    const ecsTasks = new iam.ServicePrincipal('ecs-tasks.amazonaws.com', {
      conditions: { StringEquals: { 'aws:SourceAccount': this.account } },
    });

    new iam.Role(this, 'ApiExecutionRole', {
      roleName: name(cfg, 'api-execution'),
      description: 'ECS pulls the API image and writes its logs',
      assumedBy: ecsTasks,
      inlinePolicies: {
        image: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              // 这个操作不支持限定资源
              actions: ['ecr:GetAuthorizationToken'],
              resources: ['*'],
            }),
            new iam.PolicyStatement({
              actions: [
                'ecr:BatchCheckLayerAvailability',
                'ecr:BatchGetImage',
                'ecr:GetDownloadUrlForLayer',
              ],
              resources: [arn('ecr', `repository/${name(cfg, 'api')}`)],
            }),
          ],
        }),
        logs: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              actions: ['logs:CreateLogStream', 'logs:PutLogEvents'],
              resources: [logStreams(`/ecs/${name(cfg, 'api')}`)],
            }),
          ],
        }),
      },
    });

    // 用 IAM 令牌登录数据库，不需要保存密码。集群的资源 ID 创建后才知道，
    // 所以用含环境名的数据库用户来限定环境
    const connectAs = (user: string) =>
      new iam.PolicyDocument({
        statements: [
          new iam.PolicyStatement({
            actions: ['rds-db:connect'],
            resources: [arn('rds-db', `dbuser:*/${user}`)],
          }),
        ],
      });
    new iam.Role(this, 'ApiTaskRole', {
      roleName: name(cfg, 'api-task'),
      description: 'What the API itself may do',
      assumedBy: ecsTasks,
      inlinePolicies: { database: connectAs(dbUser(cfg)) },
    });
    new iam.Role(this, 'MigrateTaskRole', {
      roleName: name(cfg, 'migrate-task'),
      description: 'What the database migration task may do',
      assumedBy: ecsTasks,
      inlinePolicies: { database: connectAs(dbMigrator(cfg)) },
    });

    this.#createDeployRole(cfg, arn, logStreams(`/ecs/${name(cfg, 'api')}`));

    if (cfg.flowLogs) {
      new iam.Role(this, 'FlowLogsRole', {
        roleName: name(cfg, 'flow-logs'),
        description: 'VPC Flow Logs writes to CloudWatch Logs',
        assumedBy: new iam.ServicePrincipal('vpc-flow-logs.amazonaws.com', {
          conditions: { StringEquals: { 'aws:SourceAccount': this.account } },
        }),
        inlinePolicies: {
          logs: new iam.PolicyDocument({
            statements: [
              new iam.PolicyStatement({
                actions: ['logs:CreateLogStream', 'logs:PutLogEvents', 'logs:DescribeLogStreams'],
                resources: [logStreams(`/vpc/${name(cfg, 'flow-logs')}`)],
              }),
            ],
          }),
        },
      });
    }
  }

  /** GitHub Actions 发布应用时使用。没有修改基础设施和 IAM 的权限 */
  #createDeployRole(
    cfg: EnvConfig,
    arn: (service: string, resource: string) => string,
    apiLogStreams: string,
  ): void {
    // 2026-07-15 以后创建的仓库，令牌中的仓库名带有不可变的 ID
    const repository = new cdk.CfnParameter(this, 'GitHubRepository', {
      description: 'owner@owner-id/repository@repository-id, as in the sub claim of GitHub',
      allowedPattern: '^[A-Za-z0-9-]+@[0-9]+/[A-Za-z0-9._-]+@[0-9]+$',
    });
    if (cfg.createsGitHubProvider) {
      const provider = new iam.CfnOIDCProvider(this, 'GitHubProvider', {
        url: `https://${GITHUB_OIDC}`,
        clientIdList: ['sts.amazonaws.com'],
      });
      // 同一账号的其他环境也依赖它
      provider.applyRemovalPolicy(cdk.RemovalPolicy.RETAIN_ON_UPDATE_OR_DELETE);
    }

    const cluster = name(cfg, 'app');
    const service = arn('ecs', `service/${cluster}/${name(cfg, 'api')}`);
    const tasks = arn('ecs', `task/${cluster}/*`);
    const taskDefinitions = ['api', 'migrate'].map((purpose) =>
      arn('ecs', `task-definition/${name(cfg, purpose)}:*`),
    );
    const webBucket = `arn:aws:s3:::${name(cfg, 'web')}-${this.account}`;
    const allow = (actions: string[], resources: string[], conditions?: iam.Conditions) =>
      new iam.PolicyStatement({ actions, resources, ...(conditions && { conditions }) });

    new iam.Role(this, 'DeployRole', {
      roleName: name(cfg, 'deploy'),
      description: 'GitHub Actions releases the application; no infrastructure changes',
      assumedBy: new iam.WebIdentityPrincipal(
        `arn:aws:iam::${this.account}:oidc-provider/${GITHUB_OIDC}`,
        {
          StringEquals: {
            [`${GITHUB_OIDC}:aud`]: 'sts.amazonaws.com',
            // GitHub 的 environment 限制了哪个分支可以使用它
            [`${GITHUB_OIDC}:sub`]: `repo:${repository.valueAsString}:environment:${cfg.env}`,
          },
        },
      ),
      inlinePolicies: {
        image: new iam.PolicyDocument({
          statements: [
            allow(['ecr:GetAuthorizationToken'], ['*']),
            allow(
              [
                'ecr:BatchCheckLayerAvailability',
                'ecr:BatchGetImage',
                'ecr:CompleteLayerUpload',
                'ecr:DescribeImages',
                'ecr:GetDownloadUrlForLayer',
                'ecr:InitiateLayerUpload',
                'ecr:PutImage',
                'ecr:UploadLayerPart',
              ],
              [arn('ecr', `repository/${name(cfg, 'api')}`)],
            ),
            allow(
              ['ssm:GetParameter', 'ssm:PutParameter'],
              [arn('ssm', `parameter/${imageTagParameter(cfg)}`)],
            ),
          ],
        }),
        api: new iam.PolicyDocument({
          statements: [
            allow(['ecs:DescribeTaskDefinition'], ['*']),
            allow(['ecs:RegisterTaskDefinition', 'ecs:RunTask'], taskDefinitions),
            allow(['ecs:DescribeServices', 'ecs:UpdateService'], [service]),
            allow(['ecs:DescribeTasks'], [tasks]),
            // 登记和运行时加上环境标签，费用才能按环境统计
            allow(['ecs:TagResource'], [...taskDefinitions, tasks], {
              StringEquals: { 'ecs:CreateAction': ['RegisterTaskDefinition', 'RunTask'] },
            }),
            allow(
              ['iam:PassRole'],
              ['api-execution', 'api-task', 'migrate-task'].map(
                (purpose) => `arn:aws:iam::${this.account}:role/${name(cfg, purpose)}`,
              ),
              { StringEquals: { 'iam:PassedToService': 'ecs-tasks.amazonaws.com' } },
            ),
            // 迁移失败时在发布记录中显示原因
            allow(['logs:GetLogEvents'], [apiLogStreams]),
          ],
        }),
        web: new iam.PolicyDocument({
          statements: [
            // 不能删除文件：已打开的页面还会用到上一版本的文件
            allow(['s3:GetObject', 's3:PutObject'], [`${webBucket}/*`]),
            allow(['s3:ListBucket'], [webBucket]),
            allow(
              ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
              [`arn:aws:cloudfront::${this.account}:distribution/*`],
              {
                StringEquals: {
                  'aws:ResourceTag/Project': cfg.project,
                  'aws:ResourceTag/Environment': cfg.env,
                },
              },
            ),
            // 从 stack 的输出中取得网址和 CloudFront 的 ID
            allow(
              ['cloudformation:DescribeStacks'],
              [arn('cloudformation', `stack/${name(cfg, 'app')}/*`)],
            ),
          ],
        }),
      },
    });
  }
}
