import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';
import { type EnvConfig, removalPolicyOf } from './config.ts';
import { API_PORT, DB_PORT, name } from './naming.ts';

export type SecurityGroupRole = 'alb' | 'app' | 'db';

export class NetworkStack extends cdk.Stack {
  readonly vpc: ec2.Vpc;
  readonly securityGroups: Record<SecurityGroupRole, ec2.SecurityGroup>;
  readonly #azs: string[];

  constructor(scope: Construct, id: string, cfg: EnvConfig, props: cdk.StackProps) {
    super(scope, id, props);
    this.#azs = [...cfg.availabilityZones];

    this.vpc = new ec2.Vpc(this, 'Vpc', {
      vpcName: name(cfg, 'vpc'),
      ipAddresses: ec2.IpAddresses.cidr(cfg.vpcCidr),
      availabilityZones: this.#azs,
      natGateways: cfg.natGateways,
      subnetConfiguration: [
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24, mapPublicIpOnLaunch: false },
        { name: 'app', subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS, cidrMask: 20 },
        { name: 'data', subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
      // 开启后会生成自定义资源。默认安全组不给任何资源使用
      restrictDefaultSecurityGroup: false,
      // 网关端点免费，让 ECR 镜像层等流量不经过 NAT
      gatewayEndpoints: {
        S3: { service: ec2.GatewayVpcEndpointAwsService.S3 },
        DynamoDb: { service: ec2.GatewayVpcEndpointAwsService.DYNAMODB },
      },
    });
    for (const tier of ['public', 'app', 'data']) {
      this.vpc.selectSubnets({ subnetGroupName: tier }).subnets.forEach((subnet, i) => {
        cdk.Tags.of(subnet).add('Name', name(cfg, `${tier}-${this.#azs[i]?.slice(-1) ?? i}`));
      });
    }

    this.securityGroups = this.#createSecurityGroups(cfg);
    if (cfg.flowLogs) this.#addFlowLogs(cfg);
  }

  /** 固定可用区，合成时不需要访问 AWS */
  override get availabilityZones(): string[] {
    return this.#azs;
  }

  #createSecurityGroups(cfg: EnvConfig): Record<SecurityGroupRole, ec2.SecurityGroup> {
    const create = (role: SecurityGroupRole, description: string) =>
      new ec2.SecurityGroup(this, `${role}SecurityGroup`, {
        vpc: this.vpc,
        securityGroupName: name(cfg, role),
        description,
        allowAllOutbound: false,
      });
    const alb = create('alb', 'Internal load balancer');
    const app = create('app', 'API tasks');
    const db = create('db', 'Aurora');

    // 托管前缀列表的 ID 因区域而异，部署时查询后传入：
    // aws ec2 describe-managed-prefix-lists --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing
    const cloudFront = new cdk.CfnParameter(this, 'CloudFrontPrefixListId', {
      description: 'ID of com.amazonaws.global.cloudfront.origin-facing in this region',
      allowedPattern: '^pl-[0-9a-f]+$',
    });
    alb.addIngressRule(
      ec2.Peer.prefixList(cloudFront.valueAsString),
      ec2.Port.tcp(80),
      'CloudFront VPC origin',
    );
    alb.connections.allowTo(app, ec2.Port.tcp(API_PORT), 'Load balancer to API');
    app.connections.allowTo(db, ec2.Port.tcp(DB_PORT), 'API to Aurora');
    app.addEgressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(443),
      'Cognito, ECR and CloudWatch Logs over HTTPS',
    );
    return { alb, app, db };
  }

  #addFlowLogs(cfg: EnvConfig): void {
    const logGroup = new logs.LogGroup(this, 'FlowLogsGroup', {
      logGroupName: `/vpc/${name(cfg, 'flow-logs')}`,
      retention: cfg.logDays,
      removalPolicy: removalPolicyOf(cfg),
    });
    this.vpc.addFlowLog('FlowLogs', {
      destination: ec2.FlowLogDestination.toCloudWatchLogs(
        logGroup,
        iam.Role.fromRoleName(this, 'FlowLogsRole', name(cfg, 'flow-logs'), { mutable: false }),
      ),
    });
  }
}
