# ADR-0002: 在 AWS 东京区域采用 SPA + serverless API，用 CDK 管理

- 状态：Proposed
- 日期：2026-12-27

## 背景

用户指定了 AWS 和 CDK。需要决定应用的整体形态和运行环境。

- 所有环境合计每月 30 美元以内（NFR-OPS-01），这是最严格的限制
- API 99% 在 3 秒内，含冷启动（NFR-PERF-04）
- 数据在东京（NFR-REG-03），发布时不停机（NFR-OPS-07）
- 考生页面都要登录后使用，基本不需要搜索引擎收录

## 决定

- **区域**：东京（ap-northeast-1）。CloudFront 等全球服务只缓存不含个人信息的内容。
- **前端**：构建成静态文件，放在 S3，经 CloudFront 分发。
- **后端**：REST API 运行在 AWS Lambda（arm64，Node.js 26）。
- **异步处理**：初期不引入队列和批处理。到时自动交卷以服务器记录的结束时间为准，具体做法在 US-007 和 Refinement 中决定。
- **IaC**：AWS CDK 2（TypeScript），由用户指定。

API 的入口（API Gateway 或 Lambda Function URL）等细节在 US-007 中决定。

## 考虑过的方案

评分前排除：AWS 以外的云、CDK 以外的 IaC（用户指定）；ECS Fargate + ALB（东京的 ALB 为每小时 0.0243 美元，每个环境每月约 17.7 美元，两个环境就约 35.5 美元，还没算计算资源，超出 NFR-OPS-01）

权重：与 selection-criteria.md 相同。

| 标准（权重） | SPA + Lambda API | Next.js SSR on Lambda | 单台 EC2 |
| --- | --- | --- | --- |
| C1 与项目的匹配度（25） | 5：满足费用、东京和不停机发布的要求 | 4：功能满足，但 SSR 对登录后的页面帮助不大 | 2：发布和故障时容易停机（NFR-OPS-07） |
| C2 团队熟悉度（20） | 5：前后端都用已熟悉的 TypeScript | 5：熟悉 Next.js | 4：Node.js 部署简单，但要管理操作系统 |
| C3 可扩展性（5） | 5：自动扩容，可以设置并发上限（NFR-PERF-06） | 4：可以扩容，但每次打开页面都要运行 Lambda | 2：要手动扩容 |
| C4 可维护性（15） | 4：前后端界限清楚，托管运行时支持到 2029 年 | 3：依赖社区的部署适配层，要跟随 Next.js 的变化 | 2：要自己升级和修补系统 |
| C5 成本（20） | 5：没有请求就不收计算费，预计在免费额度内 | 4：按用量计费，但计算量更大 | 3：小型实例费用可控，但每个环境都常驻收费 |
| C6 安全（10） | 4：没有服务器要打补丁，前端没有密钥 | 3：服务器端渲染使攻击面更大 | 2：系统漏洞要自己跟进 |
| C7 与其他选择的配合（5） | 5：CDK 对这些服务支持完善 | 3：CDK 没有官方支持的构造 | 3：CDK 能管理，但配置要自己写 |
| **加权总分** | **4.75** | **3.90** | **2.65** |

## 理由

费用上限排除了常驻的负载均衡方案。在剩下的方案中，SPA + Lambda API 没有固定的计算费用，也不用管理服务器，与单人运维最匹配。

## 放弃了什么

- **冷启动**：一段时间没有请求后，第一次响应会变慢。用小体积的打包和 arm64 控制，在负载测试中确认是否满足 NFR-PERF-04。
- **搜索引擎收录较弱**：主要影响登录前的介绍页；以后需要时，可以单独把它做成静态页面。
- **绑定 AWS**：换云需要重写 IaC 和部分接入代码。
- 首次打开要下载 JavaScript，需要按页面拆分代码，以满足 NFR-PERF-03。

## 依据的资料（2026-12-27 查阅）

- Lambda 运行时：https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html （nodejs26.x 预计 2029-04-30 弃用）
- 东京价格：https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSELB/ 、https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSLambda/ （Lambda arm64 每 GB 秒 0.0000133334 美元；每月免费 100 万次请求和 40 万 GB 秒）
- 未核实：EC2 的具体价格；Next.js 部署适配层的现状来自一般了解
