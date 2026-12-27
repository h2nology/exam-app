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
const { context } = JSON.parse(
  readFileSync(new URL('../cdk.json', import.meta.url), 'utf8'),
) as { context: Record<string, unknown> };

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

describe.each(envNames)('%s 环境', (env) => {
  const stacks = Object.entries(templates[env]);

  test('IAM 资源只出现在 iam stack，且没有自定义资源', () => {
    for (const [stack, template] of stacks) {
      for (const [id, { Type }] of resourcesOf(template)) {
        expect(Type, `${stack}/${id}`).not.toMatch(/^(Custom::|AWS::CloudFormation::CustomResource$|AWS::Lambda::)/);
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
        expect(JSON.stringify(Properties[prop]), `${stack}/${id}.${prop}`).toContain(`exam-${env}-`);
        checked.add(Type);
      }
    }
    // dev 和 test 没有扩容策略
    expect(checked.size).toBe(Object.keys(NAME_PROPS).length - (env === 'prod' ? 0 : 1));
  });

  test('所有支持标签的资源都带有项目、环境和工具标签', () => {
    for (const [, template] of stacks) {
      for (const [id, { Properties = {} }] of resourcesOf(template)) {
        if (!Array.isArray(Properties['Tags'])) continue;
        expect(Properties['Tags'], id).toEqual(expect.arrayContaining([
          { Key: 'Project', Value: 'exam' },
          { Key: 'Environment', Value: env },
          { Key: 'ManagedBy', Value: 'cdk' },
        ]));
      }
    }
  });

  test('公网不能直接访问 VPC 内的资源', () => {
    get(env, 'app').hasResourceProperties('AWS::ElasticLoadBalancingV2::LoadBalancer', { Scheme: 'internal' });
    for (const [, template] of stacks) {
      for (const [id, { Type, Properties = {} }] of resourcesOf(template)) {
        const inline = (Properties['SecurityGroupIngress'] ?? []) as unknown[];
        const rules = Type === 'AWS::EC2::SecurityGroupIngress' ? [Properties] : inline;
        for (const rule of rules) expect(JSON.stringify(rule), id).not.toMatch(/0\.0\.0\.0\/0|::\/0/);
      }
    }
  });

  test('数据库只接受来自 API 的连接，并且加密', () => {
    const ingress = Object.values(get(env, 'network').findResources('AWS::EC2::SecurityGroupIngress')) as Resource[];
    const toDb = ingress.filter((r) => r.Properties?.['FromPort'] === 5432);
    expect(toDb).toHaveLength(1);
    expect(JSON.stringify(toDb[0]?.Properties?.['SourceSecurityGroupId'])).toContain('appSecurityGroup');
    get(env, 'data').hasResourceProperties('AWS::RDS::DBCluster', {
      StorageEncrypted: true,
      ManageMasterUserPassword: true,
      EnableIAMDatabaseAuthentication: true,
    });
    get(env, 'data').hasResourceProperties('AWS::RDS::DBClusterParameterGroup', { Parameters: { 'rds.force_ssl': '1' } });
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
    for (const [kind, minutes] of [['examinee', 43_200], ['admin', 720]] as const) {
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
          Match.objectLike({ PathPattern: '/api/*', CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad' }),
        ],
      },
    });
  });
});

describe('环境之间的差异', () => {
  test.each([['dev', 1, 1, 1], ['test', 1, 1, 1], ['prod', 2, 2, 4]] as const)(
    '%s：%i 个 NAT 和数据库实例，任务 %i～%i 个',
    (env, redundancy, min, max) => {
      get(env, 'network').resourceCountIs('AWS::EC2::NatGateway', redundancy);
      get(env, 'data').resourceCountIs('AWS::RDS::DBInstance', redundancy);
      get(env, 'app').hasResourceProperties('AWS::ApplicationAutoScaling::ScalableTarget', {
        MinCapacity: min,
        MaxCapacity: max,
      });
    },
  );

  test('prod 的两个数据库实例在不同的可用区', () => {
    const instances = resourcesOf(get('prod', 'data')).filter(([, r]) => r.Type === 'AWS::RDS::DBInstance');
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
    get('prod', 'app').hasResourceProperties('AWS::ApplicationAutoScaling::ScalableTarget', { ScheduledActions: Match.absent() });
    get('prod', 'data').hasResourceProperties('AWS::RDS::DBCluster', { BackupRetentionPeriod: 7 });
  });

  test('dev 以外的数据库和用户池不会随 stack 删除', () => {
    for (const env of ['test', 'prod'] as const) {
      const stores = resourcesOf(get(env, 'data')).filter(([, r]) =>
        ['AWS::RDS::DBCluster', 'AWS::Cognito::UserPool'].includes(r.Type));
      expect(stores).toHaveLength(3);
      for (const [id, r] of stores) {
        expect(r.DeletionPolicy, id).toBe('Retain');
        expect(r.Properties?.['DeletionProtection'], id).toBeOneOf([true, 'ACTIVE']);
      }
    }
  });

  test('预算合计 1,000 美元', () => {
    expect(envNames.reduce((sum, env) => sum + loadConfig(env).monthlyBudgetUsd, 0)).toBe(1000);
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
    domain: { name: 'exam.example.com', certificateArn: 'arn:aws:acm:us-east-1:111111111111:certificate/example' },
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
