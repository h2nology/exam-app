# ADR-0012: 只公开 CloudFront，prod 全部冗余

- 状态：Accepted
- 日期：2026-12-27

## 背景

ADR-0002 选定了 CloudFront、ALB 和 Fargate，但任务数量、可用区、网络和运行时间留待 US-007 决定。目标是月可用率 99.5%、RTO 8 小时（NFR-AVL-01、NFR-AVL-02），所有环境合计每月 1,000 美元以内（NFR-OPS-01）。

## 决定

- **入口**：只有 CloudFront 面向公网。它通过 VPC origin 访问私有子网中的内部 ALB，前端和 API 使用同一个网址。
- **网络**：每个环境一个 VPC，两个可用区，分为公有、应用和数据三层子网。数据子网没有通往互联网的路由。
- **prod**：两个 API 任务（最多扩到 4 个）、每个可用区一个 NAT、Aurora 主实例加备用实例。由用户选择「全部冗余」。
- **dev 和 test**：一个任务、一个 NAT、一个数据库实例。任务每天 8:00～24:00（东京时间）运行，数据库空闲 10 分钟后暂停。
- **访问 AWS 服务**：经 NAT；S3 使用免费的网关端点。
- **数据库登录**：API 用 IAM 令牌登录，不保存密码。

## 考虑过的方案

| 问题 | 方案 | 没有采用的理由 |
| --- | --- | --- |
| prod 冗余 | 应用冗余，数据库单实例（当时的推荐） | 已能满足目标，每月便宜约 55 美元；用户选择更高的可用性 |
| prod 冗余 | 全部单份 | 任何一处故障都会停止服务 |
| 入口 | 面向公网的 ALB | 多一个公开入口；没有域名时也无法为它配置证书 |
| 访问 AWS 服务 | 接口端点代替 NAT | 需要 4 个端点，三个环境合计每月约 164 美元，比 NAT 便宜约 32 美元。但 VPC 端点不支持访问 Cognito 的登录域名，必须放弃托管登录页面（ADR-0014）。用户确认保留 NAT（2026-12-28 更正：原来按 5 个端点估算，误写为不比 NAT 便宜） |

## 理由

VPC origin 让 ALB 不必公开，也不需要自己的证书，适合目前没有域名的情况。主实例故障时，Aurora 会自动切换到另一个可用区的备用实例，不用等待重建。

## 放弃了什么

- **费用**：prod 每月约 270 美元，高于确认选择时估算的 245 美元；差额主要来自当时漏算的公网 IPv4 地址和日志、告警费用。
- dev 和 test 凌晨不能使用，暂停后的第一次访问要等约 15 秒。
- dev 和 test 的 NAT 只有一个，与 prod 不同，不能用来验证可用区故障。
- CloudFront 到 ALB 再到 API 使用 HTTP。这一段只经过 AWS 内部网络，但请求中含有登录 Cookie。用户确认长期接受，并作为例外写入 NFR-SEC-05。
- 没有自己的域名时，CloudFront 自带网址的最低版本固定为 TLS 1.0，**不满足 NFR-SEC-05**，必须在上线前配置域名。

## 依据的资料（2026-12-27 查阅）

- VPC origin：https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html
- TLS 版本：https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesGeneral.html
- Cognito 的 VPC 端点：https://docs.aws.amazon.com/cognito/latest/developerguide/vpc-interface-endpoints.html
- 自动暂停：https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html
- 东京价格：https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/
- 未核实：VPC origin 是否另外收费；Aurora PostgreSQL 17.9 是否支持自动暂停
