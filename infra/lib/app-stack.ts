import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as appscaling from 'aws-cdk-lib/aws-applicationautoscaling';
import type { Construct } from 'constructs';
import { type EnvConfig, removalPolicyOf } from './config.ts';
import type { DataStack } from './data-stack.ts';
import { CONTENT_SECURITY_POLICY } from './content-security-policy.ts';
import {
  API_PORT,
  DB_NAME,
  DB_PORT,
  dbMigrator,
  dbUser,
  HEALTH_PATH,
  imageTagParameter,
  name,
} from './naming.ts';
import type { NetworkStack, SecurityGroupRole } from './network-stack.ts';

const taskPlatform: ecs.RuntimePlatform = {
  cpuArchitecture: ecs.CpuArchitecture.ARM64,
  operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
};

/** 没有扩展名的路径是前端路由，返回 index.html */
const SPA_ROUTING = `function handler(event) {
  var request = event.request;
  if (!request.uri.split('/').pop().includes('.')) request.uri = '/index.html';
  return request;
}`;

/** 入口、前端文件和 API */
export class AppStack extends cdk.Stack {
  readonly loadBalancer: elbv2.ApplicationLoadBalancer;
  readonly targetGroup: elbv2.ApplicationTargetGroup;
  private readonly healthTargetGroup: elbv2.ApplicationTargetGroup;

  constructor(
    scope: Construct,
    id: string,
    private readonly cfg: EnvConfig,
    private readonly network: NetworkStack,
    data: DataStack,
    props: cdk.StackProps,
  ) {
    super(scope, id, props);

    this.targetGroup = this.#createTargetGroup('ApiTargets', 'api');
    // 外部检查约每 2 秒访问一次。与业务请求分开统计，否则会拉低 5xx 比例和延迟
    this.healthTargetGroup = this.#createTargetGroup('HealthTargets', 'health');
    this.loadBalancer = this.#createLoadBalancer();
    const distribution = this.#createDistribution();
    const siteOrigin = `https://${cfg.domain?.name ?? distribution.distributionDomainName}`;

    const examinee = this.#createLogin(
      'examinee',
      data.examineePool,
      siteOrigin,
      cdk.Duration.days(30),
    );
    const admin = this.#createLogin('admin', data.adminPool, siteOrigin, cdk.Duration.hours(12));

    this.#createApi({
      APP_ENV: cfg.env,
      PORT: String(API_PORT),
      SITE_ORIGIN: siteOrigin,
      DB_HOST: data.cluster.clusterEndpoint.hostname,
      DB_PORT: String(DB_PORT),
      DB_NAME,
      DB_USER: dbUser(cfg),
      EXAMINEE_USER_POOL_ID: data.examineePool.userPoolId,
      EXAMINEE_CLIENT_ID: examinee.clientId,
      EXAMINEE_LOGIN_URL: examinee.loginUrl,
      ADMIN_USER_POOL_ID: data.adminPool.userPoolId,
      ADMIN_CLIENT_ID: admin.clientId,
      ADMIN_LOGIN_URL: admin.loginUrl,
    });

    new cdk.CfnOutput(this, 'SiteOrigin', { value: siteOrigin });
    new cdk.CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
  }

  /** 按 ID 引用，避免 L2 自动增加规则；规则都写在 network stack 中 */
  #securityGroup(role: SecurityGroupRole): ec2.ISecurityGroup {
    return ec2.SecurityGroup.fromSecurityGroupId(
      this,
      `${role}SecurityGroup`,
      this.network.securityGroups[role].securityGroupId,
      { mutable: false },
    );
  }

  #createTargetGroup(id: string, purpose: string): elbv2.ApplicationTargetGroup {
    return new elbv2.ApplicationTargetGroup(this, id, {
      targetGroupName: name(this.cfg, purpose),
      vpc: this.network.vpc,
      port: API_PORT,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targetType: elbv2.TargetType.IP,
      // 这个地址不访问数据库，否则 dev 和 test 的数据库无法自动暂停
      healthCheck: { path: HEALTH_PATH, interval: cdk.Duration.seconds(15) },
      deregistrationDelay: cdk.Duration.seconds(30),
    });
  }

  #createLoadBalancer(): elbv2.ApplicationLoadBalancer {
    const loadBalancer = new elbv2.ApplicationLoadBalancer(this, 'LoadBalancer', {
      loadBalancerName: name(this.cfg, 'api'),
      vpc: this.network.vpc,
      vpcSubnets: { subnetGroupName: 'app' },
      internetFacing: false,
      securityGroup: this.#securityGroup('alb'),
      dropInvalidHeaderFields: true,
      deletionProtection: this.cfg.protectData,
    });
    // 只在 VPC 内使用 HTTP；公网一侧由 CloudFront 提供 HTTPS
    const listener = loadBalancer.addListener('Http', {
      port: 80,
      protocol: elbv2.ApplicationProtocol.HTTP,
      open: false,
      defaultTargetGroups: [this.targetGroup],
    });
    listener.addTargetGroups('Health', {
      priority: 1,
      conditions: [elbv2.ListenerCondition.pathPatterns([HEALTH_PATH])],
      targetGroups: [this.healthTargetGroup],
    });
    return loadBalancer;
  }

  #createDistribution(): cloudfront.Distribution {
    const { cfg } = this;
    const webBucket = new s3.Bucket(this, 'WebBucket', {
      bucketName: `${name(cfg, 'web')}-${this.account}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      // 发布出错时可以取回上一版本的文件
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: cdk.Duration.days(30) }],
      removalPolicy: removalPolicyOf(cfg),
    });
    const responseHeadersPolicy = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      responseHeadersPolicyName: name(cfg, 'security-headers'),
      securityHeadersBehavior: {
        contentSecurityPolicy: { contentSecurityPolicy: CONTENT_SECURITY_POLICY, override: true },
        contentTypeOptions: { override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        strictTransportSecurity: { accessControlMaxAge: cdk.Duration.days(365), override: true },
      },
    });

    return new cloudfront.Distribution(this, 'Distribution', {
      comment: name(cfg, 'site'),
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultRootObject: 'index.html',
      // 没有自己的证书时，CloudFront 把最低版本固定为 TLS 1.0
      ...(cfg.domain && {
        domainNames: [cfg.domain.name],
        certificate: acm.Certificate.fromCertificateArn(
          this,
          'Certificate',
          cfg.domain.certificateArn,
        ),
        minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      }),
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(webBucket, {
          originAccessControl: new cloudfront.S3OriginAccessControl(this, 'WebAccess', {
            originAccessControlName: name(cfg, 'web'),
          }),
        }),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy,
        functionAssociations: [
          {
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
            function: new cloudfront.Function(this, 'SpaRouting', {
              functionName: name(cfg, 'spa-routing'),
              runtime: cloudfront.FunctionRuntime.JS_2_0,
              code: cloudfront.FunctionCode.fromInline(SPA_ROUTING),
            }),
          },
        ],
      },
      additionalBehaviors: {
        '/api/*': {
          origin: origins.VpcOrigin.withApplicationLoadBalancer(this.loadBalancer, {
            vpcOriginName: name(cfg, 'api'),
            httpPort: 80,
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
          }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          // 含个人数据，不缓存
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          responseHeadersPolicy,
        },
      },
    });
  }

  /** 托管登录页面，以及由 API 使用的 client */
  #createLogin(
    kind: 'examinee' | 'admin',
    userPool: cognito.IUserPool,
    siteOrigin: string,
    session: cdk.Duration,
  ): { clientId: string; loginUrl: string } {
    const domain = new cognito.UserPoolDomain(this, `${kind}Domain`, {
      userPool,
      cognitoDomain: { domainPrefix: `${name(this.cfg, kind)}-${this.account}` },
      managedLoginVersion: cognito.ManagedLoginVersion.NEWER_MANAGED_LOGIN,
    });
    const client = new cognito.UserPoolClient(this, `${kind}Client`, {
      userPool,
      userPoolClientName: name(this.cfg, kind),
      // 用 PKCE 代替 client secret，这样没有需要保管的密钥
      generateSecret: false,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL],
        callbackUrls: [`${siteOrigin}/api/auth/${kind}/callback`],
        logoutUrls: [`${siteOrigin}/`],
      },
      supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.COGNITO],
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      accessTokenValidity: cdk.Duration.hours(1),
      idTokenValidity: cdk.Duration.hours(1),
      refreshTokenValidity: session,
    });
    // 没有 L2。没有外观设置时，新版托管页面无法显示
    new cognito.CfnManagedLoginBranding(this, `${kind}Branding`, {
      userPoolId: userPool.userPoolId,
      clientId: client.userPoolClientId,
      useCognitoProvidedValues: true,
    });
    return { clientId: client.userPoolClientId, loginUrl: domain.baseUrl() };
  }

  #createApi(environment: Record<string, string>): void {
    const { cfg, network } = this;
    const role = (purpose: string) =>
      iam.Role.fromRoleName(this, `${purpose}Role`, name(cfg, purpose), { mutable: false });

    // 每次部署时读取最近发布的版本，所以修改基础设施不会让 API 退回旧版本
    const imageTag = ssm.StringParameter.valueForStringParameter(this, imageTagParameter(cfg));
    const image = ecs.ContainerImage.fromEcrRepository(
      ecr.Repository.fromRepositoryName(this, 'ApiRepository', name(cfg, 'api')),
      imageTag,
    );
    const logGroup = new logs.LogGroup(this, 'ApiLogs', {
      logGroupName: `/ecs/${name(cfg, 'api')}`,
      retention: cfg.logDays,
      removalPolicy: removalPolicyOf(cfg),
    });
    const taskDefinition = new ecs.FargateTaskDefinition(this, 'ApiTask', {
      family: name(cfg, 'api'),
      cpu: cfg.api.cpu,
      memoryLimitMiB: cfg.api.memoryMiB,
      runtimePlatform: taskPlatform,
      taskRole: role('api-task'),
      executionRole: role('api-execution'),
    });
    taskDefinition.addContainer('api', {
      containerName: 'api',
      image,
      portMappings: [{ containerPort: API_PORT }],
      environment,
      readonlyRootFilesystem: true,
      logging: ecs.LogDrivers.awsLogs({ streamPrefix: 'api', logGroup }),
    });

    // 发布时在更新 API 之前运行一次。与 API 使用同一个镜像，但用另一个数据库用户
    const migration = new ecs.FargateTaskDefinition(this, 'MigrateTask', {
      family: name(cfg, 'migrate'),
      cpu: 256,
      memoryLimitMiB: 512,
      runtimePlatform: taskPlatform,
      taskRole: role('migrate-task'),
      executionRole: taskDefinition.obtainExecutionRole(),
    });
    migration.addContainer('migrate', {
      containerName: 'migrate',
      image,
      command: ['node', 'dist/migrate.js'],
      environment: { ...environment, DB_USER: dbMigrator(cfg), DB_APP_USER: dbUser(cfg) },
      readonlyRootFilesystem: true,
      logging: ecs.LogDrivers.awsLogs({ streamPrefix: 'migrate', logGroup }),
    });

    const service = new ecs.FargateService(this, 'ApiService', {
      serviceName: name(cfg, 'api'),
      cluster: new ecs.Cluster(this, 'Cluster', {
        clusterName: name(cfg, 'app'),
        vpc: network.vpc,
      }),
      taskDefinition,
      // Fargate 按任务计费，任务有标签才能按环境统计费用
      propagateTags: ecs.PropagatedTagSource.SERVICE,
      vpcSubnets: { subnetGroupName: 'app' },
      securityGroups: [this.#securityGroup('app')],
      // 先启动新任务再停止旧任务；新任务不健康时自动回退（NFR-OPS-07）
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      circuitBreaker: { enable: true, rollback: true },
      healthCheckGracePeriod: cdk.Duration.seconds(60),
    });
    service.attachToApplicationTargetGroup(this.targetGroup);
    service.attachToApplicationTargetGroup(this.healthTargetGroup);
    this.#scale(service);
  }

  #scale(service: ecs.FargateService): void {
    const { minTasks, maxTasks, runningHours } = this.cfg.api;
    const scaling = service.autoScaleTaskCount({ minCapacity: minTasks, maxCapacity: maxTasks });
    if (maxTasks > minTasks) {
      scaling.scaleOnCpuUtilization('Cpu', {
        policyName: name(this.cfg, 'api-cpu'),
        targetUtilizationPercent: 60,
      });
    }
    if (runningHours) {
      const at = (hour: number) => ({
        schedule: appscaling.Schedule.cron({ hour: String(hour), minute: '0' }),
        timeZone: cdk.TimeZone.ASIA_TOKYO,
      });
      scaling.scaleOnSchedule('Start', {
        ...at(runningHours.startHour),
        minCapacity: minTasks,
        maxCapacity: maxTasks,
      });
      scaling.scaleOnSchedule('Stop', {
        ...at(runningHours.stopHour),
        minCapacity: 0,
        maxCapacity: 0,
      });
    }
  }
}
