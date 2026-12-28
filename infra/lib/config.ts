import { RemovalPolicy } from 'aws-cdk-lib';
import { RetentionDays } from 'aws-cdk-lib/aws-logs';

/** 各环境的设置。环境之间的差异只写在这里，不包含任何密钥。 */
export interface EnvConfig {
  readonly project: string;
  readonly env: EnvName;
  readonly region: string;
  /** 创建云上环境时（US-011）填写；未填时合成的模板不绑定账号 */
  readonly account?: string;
  /** 与其他环境共用账号，费用要按标签区分 */
  readonly sharedAccount: boolean;
  /** 每个账号只能有一个 GitHub 的 OIDC 提供商；共用账号时只由一个环境创建 */
  readonly createsGitHubProvider: boolean;
  readonly vpcCidr: string;
  /** CloudFront VPC origin 不支持 apne1-az3，填写账号后要核对可用区名称对应的 ID */
  readonly availabilityZones: readonly string[];
  readonly natGateways: number;
  readonly api: {
    readonly cpu: number;
    readonly memoryMiB: number;
    readonly minTasks: number;
    /** 扩容上限，防止费用失控（NFR-PERF-06） */
    readonly maxTasks: number;
    /** 只在这个时段运行（东京时间）；不填表示 24 小时运行 */
    readonly runningHours?: { readonly startHour: number; readonly stopHour: number };
  };
  readonly db: {
    /** 0 表示空闲时自动暂停 */
    readonly minAcu: number;
    readonly maxAcu: number;
    /** 在另一个可用区放一个备用实例 */
    readonly standby: boolean;
    readonly backupDays: number;
  };
  /** 保留数据、开启删除保护 */
  readonly protectData: boolean;
  readonly flowLogs: boolean;
  /** 从外部检查可访问性（Route 53，资源在 us-east-1） */
  readonly externalMonitoring: boolean;
  readonly logDays: RetentionDays;
  /** 各环境之和等于 NFR-OPS-01 的 1,000 美元 */
  readonly monthlyBudgetUsd: number;
  readonly budgetAlertPercents: readonly number[];
  /** 有域名后填写；证书必须在 us-east-1 */
  readonly domain?: { readonly name: string; readonly certificateArn: string };
}

export const envNames = ['dev', 'test', 'prod'] as const;
export type EnvName = (typeof envNames)[number];

const common = {
  project: 'exam',
  region: 'ap-northeast-1',
  availabilityZones: ['ap-northeast-1a', 'ap-northeast-1c'],
  logDays: RetentionDays.THREE_MONTHS,
  budgetAlertPercents: [60, 80, 100],
} as const;

const nonProd = {
  ...common,
  sharedAccount: true,
  natGateways: 1,
  api: {
    cpu: 256,
    memoryMiB: 512,
    minTasks: 1,
    maxTasks: 1,
    runningHours: { startHour: 8, stopHour: 0 },
  },
  flowLogs: false,
  externalMonitoring: false,
  monthlyBudgetUsd: 200,
} as const;

const configs: Record<EnvName, EnvConfig> = {
  dev: {
    ...nonProd,
    env: 'dev',
    createsGitHubProvider: true,
    vpcCidr: '10.10.0.0/16',
    db: { minAcu: 0, maxAcu: 2, standby: false, backupDays: 1 },
    protectData: false,
  },
  test: {
    ...nonProd,
    env: 'test',
    createsGitHubProvider: false,
    vpcCidr: '10.20.0.0/16',
    db: { minAcu: 0, maxAcu: 4, standby: false, backupDays: 1 },
    protectData: true,
  },
  prod: {
    ...common,
    env: 'prod',
    sharedAccount: false,
    createsGitHubProvider: true,
    vpcCidr: '10.30.0.0/16',
    natGateways: 2,
    api: { cpu: 512, memoryMiB: 1024, minTasks: 2, maxTasks: 4 },
    db: { minAcu: 0.5, maxAcu: 4, standby: true, backupDays: 7 },
    protectData: true,
    flowLogs: true,
    externalMonitoring: true,
    monthlyBudgetUsd: 600,
  },
};

/** 首次创建失败时不保留，否则残留的同名资源会让重新部署失败 */
export const removalPolicyOf = (cfg: EnvConfig): RemovalPolicy =>
  cfg.protectData ? RemovalPolicy.RETAIN_ON_UPDATE_OR_DELETE : RemovalPolicy.DESTROY;

export function loadConfig(env: unknown): EnvConfig {
  const found = envNames.find((name) => name === env);
  if (!found) {
    throw new Error(`请用 -c env=<${envNames.join('|')}> 指定环境，当前值：${String(env)}`);
  }
  return configs[found];
}
