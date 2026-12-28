import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, test } from 'vitest';
import { type EnvConfig, envNames, loadConfig } from '../lib/config.ts';
import { createEnvironment } from '../lib/environment.ts';

interface Resource {
  Type: string;
  Properties?: Record<string, unknown>;
  DeletionPolicy?: string;
}

// 与 cdk synth 使用相同的 feature flag
const { context } = JSON.parse(readFileSync(new URL('../cdk.json', import.meta.url), 'utf8')) as {
  context: Record<string, unknown>;
};

function synth(cfg: EnvConfig): Record<string, Template> {
  const stacks = createEnvironment(new cdk.App({ context }), cfg);
  return Object.fromEntries(
    Object.entries(stacks).map(([key, stack]) => [key, Template.fromStack(stack)]),
  );
}
const resourcesOf = (template: Template) =>
  Object.entries((template.toJSON()['Resources'] ?? {}) as Record<string, Resource>);

const templates = Object.fromEntries(
  envNames.map((env) => [env, synth(loadConfig(env))]),
) as Record<(typeof envNames)[number], Record<string, Template>>;

const get = (env: (typeof envNames)[number], stack: string): Template => {
  const template = templates[env][stack];
  if (!template) throw new Error(`${env} 没有 ${stack} stack`);
  return template;
};

/** 每种资源中表示名称的属性 */
const NAME_PROPS: Record<string, string> = {
  'AWS::ApplicationAutoScaling::ScalingPolicy': 'PolicyName',
  'AWS::CloudWatch::Alarm': 'AlarmName',
  'AWS::Cognito::UserPool': 'UserPoolName',
  'AWS::Cognito::UserPoolClient': 'ClientName',
  'AWS::Cognito::UserPoolDomain': 'Domain',
  'AWS::EC2::SecurityGroup': 'GroupName',
  'AWS::ECR::Repository': 'RepositoryName',
  'AWS::ECS::Cluster': 'ClusterName',
  'AWS::ECS::Service': 'ServiceName',
  'AWS::ECS::TaskDefinition': 'Family',
  'AWS::ElasticLoadBalancingV2::LoadBalancer': 'Name',
  'AWS::ElasticLoadBalancingV2::TargetGroup': 'Name',
  'AWS::IAM::Role': 'RoleName',
  'AWS::Logs::LogGroup': 'LogGroupName',
  'AWS::RDS::DBCluster': 'DBClusterIdentifier',
  'AWS::RDS::DBClusterParameterGroup': 'DBClusterParameterGroupName',
  'AWS::RDS::DBInstance': 'DBInstanceIdentifier',
  'AWS::RDS::DBSubnetGroup': 'DBSubnetGroupName',
  'AWS::S3::Bucket': 'BucketName',
  'AWS::SNS::Topic': 'TopicName',
};

/** 每种资源中表示标签的属性 */
const TAG_PROPS: Record<string, string> = {
  'AWS::Budgets::Budget': 'ResourceTags',
  'AWS::CloudFront::Distribution': 'Tags',
  'AWS::Cognito::UserPool': 'UserPoolTags',
  'AWS::EC2::NatGateway': 'Tags',
  'AWS::EC2::VPC': 'Tags',
  'AWS::ECR::Repository': 'Tags',
  'AWS::ECS::Service': 'Tags',
  'AWS::ElasticLoadBalancingV2::LoadBalancer': 'Tags',
  'AWS::IAM::Role': 'Tags',
  'AWS::Logs::LogGroup': 'Tags',
  'AWS::RDS::DBCluster': 'Tags',
  'AWS::RDS::DBInstance': 'Tags',
  'AWS::Route53::HealthCheck': 'HealthCheckTags',
  'AWS::S3::Bucket': 'Tags',
  'AWS::SNS::Topic': 'Tags',
};

function alarm(
  env: (typeof envNames)[number],
  purpose: string,
  stack = 'monitor',
): Record<string, unknown> {
  const found = resourcesOf(get(env, stack)).find(
    ([, r]) => r.Properties?.['AlarmName'] === `exam-${env}-${purpose}`,
  );
  if (!found?.[1].Properties) throw new Error(`${env} 没有 ${purpose} 告警`);
  return found[1].Properties;
}

interface Statement {
  Action: string | string[];
  Resource: unknown;
  Condition?: unknown;
}
const statementsOf = (role: Record<string, unknown>): Statement[] =>
  (role['Policies'] as { PolicyDocument: { Statement: Statement[] } }[]).flatMap(
    (p) => p.PolicyDocument.Statement,
  );

function roleNamed(env: (typeof envNames)[number], purpose: string): Record<string, unknown> {
  const found = resourcesOf(get(env, 'iam')).find(
    ([, r]) => r.Properties?.['RoleName'] === `exam-${env}-${purpose}`,
  );
  if (!found?.[1].Properties) throw new Error(`${env} 没有 ${purpose} 角色`);
  return found[1].Properties;
}

describe.each(envNames)('%s 环境', (env) => {
  const stacks = Object.entries(templates[env]);

  test('IAM 资源只出现在 iam stack，且没有自定义资源', () => {
    for (const [stack, template] of stacks) {
      for (const [id, { Type }] of resourcesOf(template)) {
        expect(Type, `${stack}/${id}`).not.toMatch(
          /^(Custom::|AWS::CloudFormation::CustomResource$|AWS::Lambda::)/,
        );
        if (stack === 'iam') expect(Type, `${stack}/${id}`).toMatch(/^AWS::IAM::/);
        else expect(Type, `${stack}/${id}`).not.toMatch(/^AWS::IAM::/);
      }
    }
  });

  test('资源名称都含有环境名', () => {
    const checked = new Set<string>();
    for (const [stack, template] of stacks) {
      for (const [id, { Type, Properties = {} }] of resourcesOf(template)) {
        const prop = NAME_PROPS[Type];
        if (!prop) continue;
        expect(JSON.stringify(Properties[prop]), `${stack}/${id}.${prop}`).toContain(
          `exam-${env}-`,
        );
        checked.add(Type);
      }
    }
    // dev 和 test 没有扩容策略
    expect(checked.size).toBe(Object.keys(NAME_PROPS).length - (env === 'prod' ? 0 : 1));
  });

  test('产生费用或保存数据的资源都带有项目、环境和工具标签', () => {
    const seen = new Set<string>();
    for (const [, template] of stacks) {
      for (const [id, { Type, Properties = {} }] of resourcesOf(template)) {
        const prop = TAG_PROPS[Type];
        if (!prop) continue;
        seen.add(Type);
        const raw = Properties[prop] ?? [];
        const tags = Array.isArray(raw)
          ? Object.fromEntries(
              (raw as { Key: string; Value: string }[]).map((t) => [t.Key, t.Value]),
            )
          : raw;
        expect(tags, id).toMatchObject({ Project: 'exam', Environment: env, ManagedBy: 'cdk' });
      }
    }
    expect(seen.size).toBe(Object.keys(TAG_PROPS).length - (env === 'prod' ? 0 : 1));
  });

  test('任务继承标签，费用才能按环境统计', () => {
    get(env, 'app').hasResourceProperties('AWS::ECS::Service', { PropagateTags: 'SERVICE' });
  });

  test('外部检查和业务请求使用不同的目标组，不影响告警的比例', () => {
    const app = get(env, 'app');
    app.resourceCountIs('AWS::ElasticLoadBalancingV2::TargetGroup', 2);
    app.hasResourceProperties('AWS::ElasticLoadBalancingV2::ListenerRule', {
      Conditions: [{ Field: 'path-pattern', PathPatternConfig: { Values: ['/api/health'] } }],
      Actions: [
        { Type: 'forward', TargetGroupArn: { Ref: Match.stringLikeRegexp('^HealthTargets') } },
      ],
    });
    app.hasResourceProperties('AWS::ElasticLoadBalancingV2::Listener', {
      DefaultActions: [
        { Type: 'forward', TargetGroupArn: { Ref: Match.stringLikeRegexp('^ApiTargets') } },
      ],
    });
    app.hasResourceProperties('AWS::ECS::Service', {
      LoadBalancers: ['ApiTargets', 'HealthTargets'].map((id) =>
        Match.objectLike({ TargetGroupArn: { Ref: Match.stringLikeRegexp(`^${id}`) } }),
      ),
    });

    type Metric = { MetricName: string; Dimensions: { Name: string; Value: unknown }[] };
    const targetGroupOf = ({ Dimensions }: Metric) =>
      JSON.stringify(Dimensions.find((d) => d.Name === 'TargetGroup')?.Value);
    const fromExpression = (
      alarm(env, 'api-5xx-rate')['Metrics'] as { MetricStat?: { Metric: Metric } }[]
    )
      .flatMap((m) => m.MetricStat?.Metric ?? [])
      // 这个指标只按负载均衡器统计
      .filter((m) => m.MetricName !== 'HTTPCode_ELB_5XX_Count');
    const latency = ['p95', 'p99'].map((p) => alarm(env, `api-latency-${p}`) as unknown as Metric);
    expect(fromExpression).toHaveLength(2);
    for (const metric of [...fromExpression, ...latency]) {
      expect(targetGroupOf(metric), metric.MetricName).toContain('ApiTargets');
    }
  });

  test('5xx 告警：没有可用任务时，负载均衡器自己返回的错误也计入', () => {
    const { Metrics, ...rest } = alarm(env, 'api-5xx-rate');
    expect(rest).toMatchObject({
      Threshold: 5,
      ComparisonOperator: 'GreaterThanThreshold',
      EvaluationPeriods: 1,
      TreatMissingData: 'notBreaching',
    });
    const metrics = Metrics as {
      Expression?: string;
      MetricStat?: { Metric: { MetricName: string }; Period: number };
    }[];
    const expression = metrics.find((m) => m.Expression)?.Expression ?? '';
    // 用实际数值计算表达式
    const rate = (target: number, elb: number, requests: number) =>
      runInNewContext(expression, {
        target,
        elb,
        requests,
        FILL: (m: number) => m,
        IF: (c: boolean, a: number, b: number) => (c ? a : b),
      }) as number;
    expect(rate(0, 0, 0)).toBe(0);
    expect(rate(1, 0, 10)).toBe(10);
    expect(rate(0, 3, 0)).toBe(100);
    expect(metrics.flatMap((m) => m.MetricStat?.Metric.MetricName ?? []).sort()).toEqual([
      'HTTPCode_ELB_5XX_Count',
      'HTTPCode_Target_5XX_Count',
      'RequestCount',
    ]);
  });

  test('延迟和数据库容量告警的阈值', () => {
    for (const [purpose, metric, threshold, statistic] of [
      ['api-latency-p95', 'TargetResponseTime', 1, 'p95'],
      ['api-latency-p99', 'TargetResponseTime', 3, 'p99'],
      ['db-capacity', 'ACUUtilization', 90, undefined],
    ] as const) {
      expect(alarm(env, purpose)).toMatchObject({
        MetricName: metric,
        Threshold: threshold,
        EvaluationPeriods: 3,
        Period: 300,
        ComparisonOperator: 'GreaterThanThreshold',
        ...(statistic && { ExtendedStatistic: statistic }),
      });
    }
  });

  test('所有告警都会发送故障和恢复的通知', () => {
    for (const [, template] of stacks) {
      for (const [id, { Type, Properties = {} }] of resourcesOf(template)) {
        if (Type !== 'AWS::CloudWatch::Alarm') continue;
        expect(Properties['AlarmActions'], id).toHaveLength(1);
        expect(Properties['OKActions'], id).toHaveLength(1);
      }
    }
  });

  test('IAM 权限只限于本环境的资源', () => {
    for (const [id, { Type, Properties = {} }] of resourcesOf(get(env, 'iam'))) {
      if (Type !== 'AWS::IAM::Role') continue;
      for (const { Action, Resource, Condition } of statementsOf(Properties)) {
        // 这两个操作只能读取，而且不支持限定资源
        if (Action === 'ecr:GetAuthorizationToken' || Action === 'ecs:DescribeTaskDefinition')
          continue;
        // CloudFront 的 ID 创建后才知道，用标签限定环境
        if (JSON.stringify(Action).includes('cloudfront:')) {
          expect(Condition, id).toEqual({
            StringEquals: { 'aws:ResourceTag/Project': 'exam', 'aws:ResourceTag/Environment': env },
          });
          continue;
        }
        for (const resource of [Resource].flat()) {
          expect(JSON.stringify(resource), id).toMatch(new RegExp(`exam[-_]${env}[-_]`));
        }
      }
    }
  });

  test('发布用的角色只信任指定仓库中本环境的 job', () => {
    const { AssumeRolePolicyDocument } = roleNamed(env, 'deploy');
    const { Statement } = AssumeRolePolicyDocument as { Statement: Record<string, unknown>[] };
    expect(Statement).toHaveLength(1);
    expect(Statement[0]).toMatchObject({
      Action: 'sts:AssumeRoleWithWebIdentity',
      Condition: {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': {
            'Fn::Join': ['', ['repo:', { Ref: 'GitHubRepository' }, `:environment:${env}`]],
          },
        },
      },
    });
  });

  test('仓库参数必须带有不可变的 ID，防止同名仓库冒充', () => {
    const { AllowedPattern } = get(env, 'iam').findParameters('GitHubRepository')[
      'GitHubRepository'
    ] as { AllowedPattern: string };
    const pattern = new RegExp(AllowedPattern);
    expect('octo-org@123456/octo-repo@456789').toMatch(pattern);
    expect('octo-org/octo-repo').not.toMatch(pattern);
    expect('octo-org@1/*').not.toMatch(pattern);
  });

  test('发布用的角色只能发布应用，不能修改基础设施', () => {
    const statements = statementsOf(roleNamed(env, 'deploy'));
    expect(statements.flatMap((s) => s.Action).sort()).toEqual([
      'cloudformation:DescribeStacks',
      'cloudfront:CreateInvalidation',
      'cloudfront:GetInvalidation',
      'ecr:BatchCheckLayerAvailability',
      'ecr:BatchGetImage',
      'ecr:CompleteLayerUpload',
      'ecr:DescribeImages',
      'ecr:GetAuthorizationToken',
      'ecr:GetDownloadUrlForLayer',
      'ecr:InitiateLayerUpload',
      'ecr:PutImage',
      'ecr:UploadLayerPart',
      'ecs:DescribeServices',
      'ecs:DescribeTaskDefinition',
      'ecs:DescribeTasks',
      'ecs:RegisterTaskDefinition',
      'ecs:RunTask',
      'ecs:TagResource',
      'ecs:UpdateService',
      'iam:PassRole',
      's3:GetObject',
      's3:ListBucket',
      's3:PutObject',
      'ssm:GetParameter',
      'ssm:PutParameter',
    ]);
    // 共用账号的环境有各自的集群，不能在别的集群中运行任务
    const { ArnEquals } = statements.find((s) => s.Action === 'ecs:RunTask')?.Condition as {
      ArnEquals: Record<string, unknown>;
    };
    expect(JSON.stringify(ArnEquals['ecs:cluster'])).toContain(`cluster/exam-${env}-app"`);
    expect(statements.find((s) => s.Action === 'ecs:TagResource')?.Condition).toEqual({
      StringEquals: { 'ecs:CreateAction': ['RegisterTaskDefinition', 'RunTask'] },
    });
    const passRole = statements.find((s) => s.Action === 'iam:PassRole');
    expect(passRole?.Condition).toEqual({
      StringEquals: { 'iam:PassedToService': 'ecs-tasks.amazonaws.com' },
    });
    const passed = [passRole?.Resource].flat().map((r) => JSON.stringify(r));
    expect(passed).toHaveLength(3);
    for (const purpose of ['api-execution', 'api-task', 'migrate-task']) {
      expect(passed.join()).toContain(`role/exam-${env}-${purpose}"`);
    }
  });

  test('迁移和 API 使用不同的数据库用户，权限不能互换', () => {
    const connects = (purpose: string) =>
      JSON.stringify(
        statementsOf(roleNamed(env, purpose)).find((s) => s.Action === 'rds-db:connect')?.Resource,
      );
    expect(connects('api-task')).toContain(`exam_${env}_app`);
    expect(connects('migrate-task')).toContain(`exam_${env}_migrator`);
    const taskOf = (purpose: string) => {
      const found = resourcesOf(get(env, 'app')).find(
        ([, r]) => r.Properties?.['Family'] === `exam-${env}-${purpose}`,
      );
      return found?.[1].Properties as {
        TaskRoleArn: unknown;
        ContainerDefinitions: {
          Command?: string[];
          Image: unknown;
          Environment: { Name: string; Value: unknown }[];
        }[];
      };
    };
    const migrate = taskOf('migrate');
    expect(JSON.stringify(migrate.TaskRoleArn)).toContain(`role/exam-${env}-migrate-task`);
    const [container] = migrate.ContainerDefinitions;
    expect(container?.Command).toEqual(['node', 'dist/migrate.js']);
    expect(container?.Image).toEqual(taskOf('api').ContainerDefinitions[0]?.Image);
    expect(container?.Environment).toEqual(
      expect.arrayContaining([
        { Name: 'DB_USER', Value: `exam_${env}_migrator` },
        { Name: 'DB_APP_USER', Value: `exam_${env}_app` },
      ]),
    );
  });

  test('发布时不停机，启动失败时自动回退，已发布的镜像不会改变', () => {
    get(env, 'app').hasResourceProperties('AWS::ECS::Service', {
      DeploymentConfiguration: {
        MinimumHealthyPercent: 100,
        MaximumPercent: 200,
        DeploymentCircuitBreaker: { Enable: true, Rollback: true },
      },
    });
    get(env, 'data').hasResourceProperties('AWS::ECR::Repository', {
      ImageTagMutability: 'IMMUTABLE',
    });
  });

  test('重新部署 IaC 时使用最近发布的镜像版本，不会退回旧版本', () => {
    const params = Object.entries(
      get(env, 'app').findParameters('*', { Type: 'AWS::SSM::Parameter::Value<String>' }),
      // CDK 自己的参数
    ).filter(([key]) => key !== 'BootstrapVersion');
    expect(params).toHaveLength(1);
    const [id, param] = params[0] ?? [];
    expect(param).toMatchObject({ Default: `exam-${env}-api-image-tag` });
    const [image] = resourcesOf(get(env, 'app'))
      .filter(([, r]) => r.Properties?.['Family'] === `exam-${env}-api`)
      .map(([, r]) => JSON.stringify(r.Properties?.['ContainerDefinitions']));
    expect(image).toContain(JSON.stringify({ Ref: id }));
    // 由 IaC 创建时，修改标签或说明也会把值改回初始值
    for (const [, template] of stacks) template.resourceCountIs('AWS::SSM::Parameter', 0);
  });

  test('公网不能直接访问 VPC 内的资源', () => {
    get(env, 'app').hasResourceProperties('AWS::ElasticLoadBalancingV2::LoadBalancer', {
      Scheme: 'internal',
    });
    for (const [, template] of stacks) {
      for (const [id, { Type, Properties = {} }] of resourcesOf(template)) {
        const inline = (Properties['SecurityGroupIngress'] ?? []) as unknown[];
        const rules = Type === 'AWS::EC2::SecurityGroupIngress' ? [Properties] : inline;
        for (const rule of rules)
          expect(JSON.stringify(rule), id).not.toMatch(/0\.0\.0\.0\/0|::\/0/);
      }
    }
  });

  test('只有 S3 使用 VPC 端点', () => {
    const endpoints = Object.values(
      get(env, 'network').findResources('AWS::EC2::VPCEndpoint'),
    ) as Resource[];
    expect(endpoints).toHaveLength(1);
    expect(JSON.stringify(endpoints[0]?.Properties?.['ServiceName'])).toContain('.s3');
  });

  test('数据库只接受来自 API 的连接，并且加密', () => {
    const ingress = Object.values(
      get(env, 'network').findResources('AWS::EC2::SecurityGroupIngress'),
    ) as Resource[];
    const toDb = ingress.filter((r) => r.Properties?.['FromPort'] === 5432);
    expect(toDb).toHaveLength(1);
    expect(JSON.stringify(toDb[0]?.Properties?.['SourceSecurityGroupId'])).toContain(
      'appSecurityGroup',
    );
    get(env, 'data').hasResourceProperties('AWS::RDS::DBCluster', {
      StorageEncrypted: true,
      ManageMasterUserPassword: true,
      EnableIAMDatabaseAuthentication: true,
      // 只用来创建数据库用户，不需要进入 VPC
      EnableHttpEndpoint: true,
    });
    get(env, 'data').hasResourceProperties('AWS::RDS::DBClusterParameterGroup', {
      Parameters: { 'rds.force_ssl': '1' },
    });
  });

  test('管理员强制多因素认证且不能自行注册', () => {
    get(env, 'data').hasResourceProperties('AWS::Cognito::UserPool', {
      UserPoolName: `exam-${env}-admin`,
      MfaConfiguration: 'ON',
      EnabledMfas: ['SOFTWARE_TOKEN_MFA'],
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: true },
      Policies: { PasswordPolicy: Match.objectLike({ MinimumLength: 12 }) },
    });
    get(env, 'data').hasResourceProperties('AWS::Cognito::UserPool', {
      UserPoolName: `exam-${env}-examinee`,
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: false },
    });
  });

  test('登录有效期：考生 30 天，管理员 12 小时', () => {
    for (const [kind, minutes] of [
      ['examinee', 43_200],
      ['admin', 720],
    ] as const) {
      get(env, 'app').hasResourceProperties('AWS::Cognito::UserPoolClient', {
        ClientName: `exam-${env}-${kind}`,
        RefreshTokenValidity: minutes,
        GenerateSecret: false,
      });
    }
  });

  test('API 响应不缓存', () => {
    get(env, 'app').hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: {
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: '/api/*',
            CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
          }),
        ],
      },
    });
  });
});

describe('环境之间的差异', () => {
  test.each([
    ['dev', 1, 1, 1],
    ['test', 1, 1, 1],
    ['prod', 2, 2, 4],
  ] as const)('%s：%i 个 NAT 和数据库实例，任务 %i～%i 个', (env, redundancy, min, max) => {
    get(env, 'network').resourceCountIs('AWS::EC2::NatGateway', redundancy);
    get(env, 'data').resourceCountIs('AWS::RDS::DBInstance', redundancy);
    get(env, 'app').hasResourceProperties('AWS::ApplicationAutoScaling::ScalableTarget', {
      MinCapacity: min,
      MaxCapacity: max,
    });
  });

  test('prod 的两个数据库实例在不同的可用区', () => {
    const instances = resourcesOf(get('prod', 'data')).filter(
      ([, r]) => r.Type === 'AWS::RDS::DBInstance',
    );
    expect(new Set(instances.map(([, r]) => r.Properties?.['AvailabilityZone'])).size).toBe(2);
  });

  test('dev 和 test 夜间停止并暂停数据库，prod 不停', () => {
    for (const env of ['dev', 'test'] as const) {
      get(env, 'app').hasResourceProperties('AWS::ApplicationAutoScaling::ScalableTarget', {
        ScheduledActions: Match.arrayWith([
          Match.objectLike({
            Schedule: 'cron(0 0 * * ? *)',
            Timezone: 'Asia/Tokyo',
            ScalableTargetAction: { MinCapacity: 0, MaxCapacity: 0 },
          }),
        ]),
      });
      get(env, 'data').hasResourceProperties('AWS::RDS::DBCluster', {
        ServerlessV2ScalingConfiguration: { MinCapacity: 0, SecondsUntilAutoPause: 600 },
      });
    }
    get('prod', 'app').hasResourceProperties('AWS::ApplicationAutoScaling::ScalableTarget', {
      ScheduledActions: Match.absent(),
    });
    get('prod', 'data').hasResourceProperties('AWS::RDS::DBCluster', { BackupRetentionPeriod: 7 });
  });

  test('dev 以外的数据库和用户池不会随 stack 删除', () => {
    for (const env of ['test', 'prod'] as const) {
      const stores = resourcesOf(get(env, 'data')).filter(([, r]) =>
        ['AWS::RDS::DBCluster', 'AWS::Cognito::UserPool'].includes(r.Type),
      );
      expect(stores).toHaveLength(3);
      for (const [id, r] of stores) {
        expect(r.DeletionPolicy, id).toBe('RetainExceptOnCreate');
        expect(r.Properties?.['DeletionProtection'], id).toBeOneOf([true, 'ACTIVE']);
      }
    }
  });

  test('各环境的费用告警合计为 600、800 和 1,000 美元', () => {
    const totals = [0, 0, 0];
    for (const env of envNames) {
      const [found] = resourcesOf(get(env, 'monitor')).filter(
        ([, r]) => r.Type === 'AWS::Budgets::Budget',
      );
      const { Budget, NotificationsWithSubscribers } = found?.[1].Properties as {
        Budget: { BudgetLimit: { Amount: number } };
        NotificationsWithSubscribers: { Notification: { Threshold: number } }[];
      };
      expect(NotificationsWithSubscribers).toHaveLength(totals.length);
      NotificationsWithSubscribers.forEach(({ Notification }, i) => {
        totals[i] = (totals[i] ?? 0) + (Budget.BudgetLimit.Amount * Notification.Threshold) / 100;
      });
    }
    expect(totals).toEqual([600, 800, 1000]);
  });

  test('共用账号的环境按标签统计预算，prod 统计整个账号', () => {
    const filters = (env: (typeof envNames)[number]) => {
      const [budget] = resourcesOf(get(env, 'monitor')).filter(
        ([, r]) => r.Type === 'AWS::Budgets::Budget',
      );
      return (budget?.[1].Properties?.['Budget'] as { CostFilters?: unknown }).CostFilters;
    };
    expect(filters('dev')).toEqual({ TagKeyValue: ['user:Environment$dev'] });
    expect(filters('test')).toEqual({ TagKeyValue: ['user:Environment$test'] });
    expect(filters('prod')).toBeUndefined();
  });

  test('prod 连续 5 分钟没有正常任务或无法从外部访问时告警，没有数据也算故障', () => {
    expect(alarm('prod', 'api-no-healthy-task')).toMatchObject({
      MetricName: 'HealthyHostCount',
      Threshold: 1,
      EvaluationPeriods: 5,
      Period: 60,
      TreatMissingData: 'breaching',
    });
    expect(alarm('prod', 'site-unreachable', 'external')).toMatchObject({
      MetricName: 'HealthCheckStatus',
      Threshold: 1,
      EvaluationPeriods: 5,
      Period: 60,
      TreatMissingData: 'breaching',
    });
  });

  test('GitHub 的 OIDC 提供商只由指定的环境创建，共用账号的环境中最多一个', () => {
    // 账号中已有提供商时，所有环境都不创建（infra/README.md）
    const creators = envNames.filter((env) => loadConfig(env).createsGitHubProvider);
    expect(creators.filter((env) => loadConfig(env).sharedAccount).length).toBeLessThanOrEqual(1);
    for (const env of envNames) {
      get(env, 'iam').resourceCountIs('AWS::IAM::OIDCProvider', creators.includes(env) ? 1 : 0);
    }
  });

  test('OIDC 提供商不随 stack 删除，因为同一账号的其他环境也使用它', () => {
    const { iam } = synth({ ...loadConfig('dev'), createsGitHubProvider: true });
    if (!iam) throw new Error('没有 iam stack');
    iam.hasResource('AWS::IAM::OIDCProvider', {
      Properties: {
        Url: 'https://token.actions.githubusercontent.com',
        ClientIdList: ['sts.amazonaws.com'],
      },
      DeletionPolicy: 'RetainExceptOnCreate',
    });
  });

  test('只有 prod 从外部监控', () => {
    get('prod', 'external').hasResourceProperties('AWS::Route53::HealthCheck', {
      HealthCheckConfig: Match.objectLike({ Type: 'HTTPS', ResourcePath: '/api/health' }),
    });
    expect(templates.dev['external']).toBeUndefined();
  });
});

test('设置域名后使用 TLS 1.2 以上和自己的网址', () => {
  const { app } = synth({
    ...loadConfig('prod'),
    domain: {
      name: 'exam.example.com',
      certificateArn: 'arn:aws:acm:us-east-1:111111111111:certificate/example',
    },
  });
  app?.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: {
      Aliases: ['exam.example.com'],
      ViewerCertificate: Match.objectLike({ MinimumProtocolVersion: 'TLSv1.2_2021' }),
    },
  });
  app?.hasResourceProperties('AWS::Cognito::UserPoolClient', {
    CallbackURLs: ['https://exam.example.com/api/auth/examinee/callback'],
  });
});

test('未指定或写错环境时报错', () => {
  expect(() => loadConfig(undefined)).toThrow('-c env=');
  expect(() => loadConfig('production')).toThrow('production');
});

test('前端路由返回 index.html，文件保持原路径', () => {
  const [fn] = resourcesOf(get('dev', 'app')).filter(
    ([, r]) => r.Type === 'AWS::CloudFront::Function',
  );
  const handler = runInNewContext(
    `${String(fn?.[1].Properties?.['FunctionCode'])}; handler;`,
  ) as (event: { request: { uri: string } }) => { uri: string };
  const route = (uri: string) => handler({ request: { uri } }).uri;
  expect(route('/')).toBe('/index.html');
  expect(route('/exams/12')).toBe('/index.html');
  expect(route('/v1.2/exams')).toBe('/index.html');
  expect(route('/assets/app.js')).toBe('/assets/app.js');
});
