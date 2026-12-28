import * as cdk from 'aws-cdk-lib';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cw from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as sns from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import type { Construct } from 'constructs';
import type { AppStack } from './app-stack.ts';
import type { EnvConfig } from './config.ts';
import type { DataStack } from './data-stack.ts';
import { HEALTH_PATH, name } from './naming.ts';

/** 接收告警的邮箱是个人信息，所以部署时传入，不写进仓库 */
function alertEmail(stack: cdk.Stack): string {
  return new cdk.CfnParameter(stack, 'AlertEmail', {
    description: 'Email address that receives the alerts',
    allowedPattern: '^[^@ ]+@[^@ ]+$',
    noEcho: true,
  }).valueAsString;
}

function alertAction(stack: cdk.Stack, cfg: EnvConfig, email: string): SnsAction {
  const topic = new sns.Topic(stack, 'Alerts', { topicName: name(cfg, 'alerts') });
  topic.addSubscription(new EmailSubscription(email));
  return new SnsAction(topic);
}

/** 应用、数据库和费用的告警 */
export class MonitorStack extends cdk.Stack {
  constructor(
    scope: Construct,
    id: string,
    cfg: EnvConfig,
    app: AppStack,
    data: DataStack,
    props: cdk.StackProps,
  ) {
    super(scope, id, props);
    const email = alertEmail(this);
    const action = alertAction(this, cfg, email);
    const alarm = (purpose: string, options: cw.CreateAlarmOptions & { metric: cw.IMetric }) => {
      const created = new cw.Alarm(this, purpose, {
        alarmName: name(cfg, purpose),
        // 没有请求或夜间停止时没有数据，不算故障
        treatMissingData: cw.TreatMissingData.NOT_BREACHING,
        ...options,
      });
      created.addAlarmAction(action);
      created.addOkAction(action);
    };

    const { metrics } = app.targetGroup;
    const fiveMinutes = { period: cdk.Duration.minutes(5) };
    alarm('api-5xx-rate', {
      alarmDescription: '5xx 超过全部请求的 5%（NFR-OPS-02）',
      metric: new cw.MathExpression({
        label: '5xx (%)',
        // 没有可用任务时，负载均衡器自己返回 503，而且不计入 requests，所以分母也要加上。
        // elb 只能按整个负载均衡器统计，含外部检查的请求：没有业务请求时，一次 502 也会告警。
        // 502 和 504 会在分母中重复计算，比例略偏低。两者都可以接受
        expression:
          'IF(FILL(requests, 0) + FILL(elb, 0) > 0, 100 * (FILL(target, 0) + FILL(elb, 0)) / (FILL(requests, 0) + FILL(elb, 0)), 0)',
        usingMetrics: {
          target: metrics.httpCodeTarget(elbv2.HttpCodeTarget.TARGET_5XX_COUNT, fiveMinutes),
          elb: app.loadBalancer.metrics.httpCodeElb(elbv2.HttpCodeElb.ELB_5XX_COUNT, fiveMinutes),
          requests: metrics.custom('RequestCount', { ...fiveMinutes, statistic: 'Sum' }),
        },
        ...fiveMinutes,
      }),
      threshold: 5,
      comparisonOperator: cw.ComparisonOperator.GREATER_THAN_THRESHOLD,
      evaluationPeriods: 1,
    });
    for (const [statistic, seconds] of [
      ['p95', 1],
      ['p99', 3],
    ] as const) {
      alarm(`api-latency-${statistic}`, {
        alarmDescription: `API 响应时间的 ${statistic} 超过 ${seconds} 秒，持续 15 分钟（NFR-PERF-04）`,
        metric: metrics.targetResponseTime({ ...fiveMinutes, statistic }),
        threshold: seconds,
        comparisonOperator: cw.ComparisonOperator.GREATER_THAN_THRESHOLD,
        evaluationPeriods: 3,
      });
    }
    alarm('db-capacity', {
      alarmDescription: '数据库容量接近上限，持续 15 分钟',
      metric: data.cluster.metricACUUtilization(fiveMinutes),
      threshold: 90,
      comparisonOperator: cw.ComparisonOperator.GREATER_THAN_THRESHOLD,
      evaluationPeriods: 3,
    });
    if (!cfg.api.runningHours) {
      alarm('api-no-healthy-task', {
        alarmDescription: '5 分钟内没有正常的 API 任务',
        metric: app.targetGroup.metrics.healthyHostCount({
          period: cdk.Duration.minutes(1),
          statistic: 'Maximum',
        }),
        threshold: 1,
        comparisonOperator: cw.ComparisonOperator.LESS_THAN_THRESHOLD,
        evaluationPeriods: 5,
        treatMissingData: cw.TreatMissingData.BREACHING,
      });
    }

    // 没有 L2。共用账号的环境按标签区分，需要在账单中启用 Environment 成本分配标签
    new budgets.CfnBudget(this, 'Budget', {
      budget: {
        budgetName: name(cfg, 'monthly'),
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: cfg.monthlyBudgetUsd, unit: 'USD' },
        ...(cfg.sharedAccount && {
          costFilters: { TagKeyValue: [`user:Environment$${cfg.env}`] },
        }),
      },
      notificationsWithSubscribers: cfg.budgetAlertPercents.map((threshold) => ({
        notification: {
          notificationType: 'ACTUAL',
          comparisonOperator: 'GREATER_THAN',
          threshold,
          thresholdType: 'PERCENTAGE',
        },
        subscribers: [{ subscriptionType: 'EMAIL', address: email }],
      })),
    });
  }
}

/** 从外部检查能否访问。Route 53 的指标只在 us-east-1，所以单独一个 stack */
export class ExternalMonitorStack extends cdk.Stack {
  constructor(scope: Construct, id: string, cfg: EnvConfig, props: cdk.StackProps) {
    super(scope, id, props);
    const siteHost = new cdk.CfnParameter(this, 'SiteHost', {
      description: 'Host name of the site, from the SiteOrigin output of the app stack',
      allowedPattern: '^[a-z0-9.-]+$',
    });
    const healthCheck = new route53.HealthCheck(this, 'SiteCheck', {
      type: route53.HealthCheckType.HTTPS,
      fqdn: siteHost.valueAsString,
      resourcePath: HEALTH_PATH,
      requestInterval: cdk.Duration.seconds(30),
      failureThreshold: 3,
    });
    cdk.Tags.of(healthCheck).add('Name', name(cfg, 'site'));
    const alarm = new cw.Alarm(this, 'SiteUnreachable', {
      alarmName: name(cfg, 'site-unreachable'),
      alarmDescription: '连续 5 分钟无法从外部访问（NFR-OPS-02）',
      metric: new cw.Metric({
        namespace: 'AWS/Route53',
        metricName: 'HealthCheckStatus',
        dimensionsMap: { HealthCheckId: healthCheck.healthCheckId },
        statistic: 'Minimum',
        period: cdk.Duration.minutes(1),
      }),
      threshold: 1,
      comparisonOperator: cw.ComparisonOperator.LESS_THAN_THRESHOLD,
      evaluationPeriods: 5,
      treatMissingData: cw.TreatMissingData.BREACHING,
    });
    const action = alertAction(this, cfg, alertEmail(this));
    alarm.addAlarmAction(action);
    alarm.addOkAction(action);
  }
}
