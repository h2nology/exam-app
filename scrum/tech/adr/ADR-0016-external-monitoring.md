# ADR-0016: 用 Route 53 健康检查从外部监控 prod

- 状态：Accepted
- 日期：2026-12-27

## 背景

prod 连续 5 分钟无法访问时要发邮件（NFR-OPS-02），并统计每月可用率（NFR-AVL-01）。ADR-0010 把外部监控和前端性能数据的做法留待 US-007 决定。

## 决定

- **外部监控**：Route 53 健康检查每 30 秒访问一次 prod 的 `/api/health`，连续 5 分钟失败时通过 SNS 发邮件。
- **所在区域**：Route 53 的指标只在 us-east-1 提供，所以健康检查和告警放在那里。其中没有用户数据，不违反 NFR-REG-03。
- **前端性能**：前端把页面的 LCP 发给自己的 API，写入日志后在 CloudWatch 中统计，不使用收费的真实用户监控服务。

## 考虑过的方案

- **CloudWatch Synthetics**：能用真实浏览器检查登录等操作，但每 5 分钟一次时每月约十几美元，还要维护脚本和运行环境。

## 理由

目前只需要知道服务能否访问，健康检查每月约几美元，也没有需要维护的脚本。

## 放弃了什么

- 只能确认 CloudFront、ALB 和 API 有响应。`/api/health` 不访问数据库，数据库故障由 5xx 告警发现。为了不让外部检查的请求拉低 5xx 比例，它使用单独的目标组。
- 页面显示错误、登录失败等问题不会触发这项告警。

## 依据的资料（2026-12-27 查阅）

- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/monitoring-health-checks.html
- 价格：https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRoute53/
