import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';
import type { EnvConfig } from './config.ts';
import { dbUser, name } from './naming.ts';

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

    new iam.Role(this, 'ApiTaskRole', {
      roleName: name(cfg, 'api-task'),
      description: 'What the API itself may do',
      assumedBy: ecsTasks,
      inlinePolicies: {
        // 用 IAM 令牌登录数据库，不需要保存密码。集群的资源 ID 创建后才知道，
        // 所以用含环境名的数据库用户来限定环境
        database: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              actions: ['rds-db:connect'],
              resources: [arn('rds-db', `dbuser:*/${dbUser(cfg)}`)],
            }),
          ],
        }),
      },
    });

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
}
