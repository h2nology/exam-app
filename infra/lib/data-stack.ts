import * as cdk from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import { type EnvConfig, removalPolicyOf } from './config.ts';
import { DB_NAME, DB_PORT, imageTagParameter, name } from './naming.ts';
import type { NetworkStack } from './network-stack.ts';

/** 保存数据的资源：数据库、账号和镜像 */
export class DataStack extends cdk.Stack {
  readonly cluster: rds.DatabaseCluster;
  readonly examineePool: cognito.UserPool;
  readonly adminPool: cognito.UserPool;

  constructor(
    scope: Construct,
    id: string,
    cfg: EnvConfig,
    network: NetworkStack,
    props: cdk.StackProps,
  ) {
    super(scope, id, props);
    const removalPolicy = removalPolicyOf(cfg);

    this.cluster = this.#createDatabase(cfg, network, removalPolicy);

    const poolDefaults = {
      featurePlan: cognito.FeaturePlan.ESSENTIALS,
      signInAliases: { email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      // 只要求长度，不强制字符种类（NFR-SEC-01）
      passwordPolicy: {
        minLength: 12,
        requireDigits: false,
        requireLowercase: false,
        requireSymbols: false,
        requireUppercase: false,
      },
      deletionProtection: cfg.protectData,
      removalPolicy,
    } satisfies cognito.UserPoolProps;

    this.examineePool = new cognito.UserPool(this, 'ExamineePool', {
      ...poolDefaults,
      userPoolName: name(cfg, 'examinee'),
      selfSignUpEnabled: true,
      mfa: cognito.Mfa.OFF,
    });
    // Cognito 的强制 MFA 只能对整个用户池生效，所以管理员单独一个（NFR-SEC-02）
    this.adminPool = new cognito.UserPool(this, 'AdminPool', {
      ...poolDefaults,
      userPoolName: name(cfg, 'admin'),
      selfSignUpEnabled: false,
      mfa: cognito.Mfa.REQUIRED,
      mfaSecondFactor: { otp: true, sms: false },
    });

    new ecr.Repository(this, 'ApiRepository', {
      repositoryName: name(cfg, 'api'),
      imageTagMutability: ecr.TagMutability.IMMUTABLE,
      imageScanOnPush: true,
      lifecycleRules: [{ description: '只保留最近 20 个镜像', maxImageCount: 20 }],
      removalPolicy,
    });
    // 初始值只在首次创建时使用。之后由发布流程更新，重新部署这个 stack 不会改回去
    new ssm.StringParameter(this, 'ApiImageTag', {
      parameterName: imageTagParameter(cfg),
      description: 'Tag of the API image that is running; updated by every release',
      stringValue: 'none',
    });
  }

  #createDatabase(
    cfg: EnvConfig,
    network: NetworkStack,
    removalPolicy: cdk.RemovalPolicy,
  ): rds.DatabaseCluster {
    const engine = rds.DatabaseClusterEngine.auroraPostgres({
      version: rds.AuroraPostgresEngineVersion.VER_17_9,
    });
    const [primaryAz, standbyAz] = network.availabilityZones;
    return new rds.DatabaseCluster(this, 'Database', {
      clusterIdentifier: name(cfg, 'db'),
      engine,
      defaultDatabaseName: DB_NAME,
      port: DB_PORT,
      // 主密码由 RDS 生成、保管和轮换。API 不使用它，而是用 IAM 登录
      credentials: rds.Credentials.fromUsername('exam_master'),
      manageMasterUserPassword: true,
      iamAuthentication: true,
      // 创建数据库用户时使用（infra/README.md）。只有能读取主密码的 IAM 身份才能调用
      enableDataApi: true,
      writer: rds.ClusterInstance.serverlessV2('Writer', {
        instanceIdentifier: name(cfg, 'db-1'),
        availabilityZone: primaryAz,
      }),
      readers: cfg.db.standby
        ? [
            // 与主实例保持相同容量，故障时立即接替
            rds.ClusterInstance.serverlessV2('Standby', {
              instanceIdentifier: name(cfg, 'db-2'),
              availabilityZone: standbyAz,
              scaleWithWriter: true,
            }),
          ]
        : [],
      serverlessV2MinCapacity: cfg.db.minAcu,
      serverlessV2MaxCapacity: cfg.db.maxAcu,
      ...(cfg.db.minAcu === 0 && { serverlessV2AutoPauseDuration: cdk.Duration.minutes(10) }),
      vpc: network.vpc,
      subnetGroup: new rds.SubnetGroup(this, 'DatabaseSubnets', {
        subnetGroupName: name(cfg, 'db'),
        description: 'Isolated subnets for Aurora',
        vpc: network.vpc,
        vpcSubnets: { subnetGroupName: 'data' },
        removalPolicy,
      }),
      securityGroups: [
        ec2.SecurityGroup.fromSecurityGroupId(
          this,
          'DbSecurityGroup',
          network.securityGroups.db.securityGroupId,
          { mutable: false },
        ),
      ],
      parameterGroup: new rds.ParameterGroup(this, 'DatabaseParameters', {
        name: name(cfg, 'db'),
        description: 'Require TLS',
        engine,
        parameters: { 'rds.force_ssl': '1' },
      }),
      storageEncrypted: true,
      backup: {
        retention: cdk.Duration.days(cfg.db.backupDays),
        // 东京时间 3:00～3:30
        preferredWindow: '18:00-18:30',
      },
      preferredMaintenanceWindow: 'sat:19:00-sat:19:30',
      deletionProtection: cfg.protectData,
      removalPolicy,
    });
  }
}
