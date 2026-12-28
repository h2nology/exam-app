import * as cdk from 'aws-cdk-lib';
import { AppStack } from './app-stack.ts';
import type { EnvConfig } from './config.ts';
import { DataStack } from './data-stack.ts';
import { IamStack } from './iam-stack.ts';
import { ExternalMonitorStack, MonitorStack } from './monitor-stacks.ts';
import { name } from './naming.ts';
import { NetworkStack } from './network-stack.ts';

/** 创建一个环境的全部 stack，按部署顺序排列 */
export function createEnvironment(app: cdk.App, cfg: EnvConfig) {
  const props = (purpose: string, region = cfg.region): cdk.StackProps => ({
    stackName: name(cfg, purpose),
    env: { region, ...(cfg.account && { account: cfg.account }) },
    terminationProtection: cfg.protectData,
  });
  const id = (purpose: string) => name(cfg, purpose);

  const iam = new IamStack(app, id('iam'), cfg, props('iam'));
  const network = new NetworkStack(app, id('network'), cfg, props('network'));
  const data = new DataStack(app, id('data'), cfg, network, props('data'));
  const api = new AppStack(app, id('app'), cfg, network, data, props('app'));
  const monitor = new MonitorStack(app, id('monitor'), cfg, api, data, props('monitor'));
  // 角色按名称引用，CDK 看不出依赖，所以明确写出
  network.addStackDependency(iam);
  api.addStackDependency(iam);

  const external = cfg.externalMonitoring
    ? new ExternalMonitorStack(
        app,
        id('external-monitor'),
        cfg,
        props('external-monitor', 'us-east-1'),
      )
    : undefined;

  cdk.Validations.of(app).acknowledge({
    id: 'CloudFormation-Validate::W3010',
    reason: '固定可用区，合成时不需要访问 AWS，也能避开 VPC origin 不支持的 apne1-az3',
  });
  cdk.Tags.of(app).add('Project', cfg.project);
  cdk.Tags.of(app).add('Environment', cfg.env);
  cdk.Tags.of(app).add('ManagedBy', 'cdk');

  return { iam, network, data, app: api, monitor, ...(external && { external }) };
}
