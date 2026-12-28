# ADR-0018: API 滚动更新，发布前用一次性任务执行迁移

- 状态：Accepted
- 日期：2026-12-28

## 背景

发布时不能停机，失败后要在 30 分钟内回退（NFR-OPS-07）。数据库在隔离的子网中，GitHub Actions 不能直接连接。API 不应该有修改表结构的权限。

## 决定

- **发布方式**：ECS 滚动更新，由用户在对话中选择。先启动新任务，健康后再停止旧任务；启动失败时自动回退。
- **迁移**：更新 API 之前，用同一个镜像运行一次 ECS 任务 `exam-<env>-migrate`。它使用单独的角色和数据库用户 `exam_<env>_migrator`。
- **镜像版本**：保存在参数 `exam-<env>-api-image-tag` 中。发布流程更新它，IaC 只读取，也不创建它。
- **首次创建数据库用户**：通过 RDS Data API 执行 SQL，不需要进入 VPC。

## 考虑过的方案

- **蓝绿发布**：切换流量之前可以先运行冒烟测试，回退也更快。但要增加目标组和测试入口，而且服务同时使用两个目标组，是否支持还没有确认。
- **API 启动时执行迁移**：不需要另外的任务，但 API 会有修改表结构的权限，多个任务同时启动时还会互相冲突。
- **由发布流程更新 CloudFormation 的参数**：版本也不会退回，但需要更新 stack 的权限，发布用的角色就能修改基础设施。

## 理由

现有的 IaC 已经支持滚动更新，没有额外费用。迁移使用单独的用户后，API 有漏洞时，攻击者也不能修改表结构。

## 放弃了什么

- 冒烟测试在流量切换之后才运行，有问题时用户可能短暂遇到。
- 发布期间新旧版本同时运行，所以迁移和 API 的改动都要兼容上一版本。
- 开启 Data API 后，多了一种访问数据库的途径。调用者必须有 IAM 权限，并且能读取主密码；应用和 CI/CD 的角色都没有。

## 依据的资料（2026-12-28 查阅）

- Data API 支持的区域和版本：https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.Aurora_Fea_Regions_DB-eng.Feature.Data_API.html
- 各 IAM 操作能否限定资源：https://servicereference.us-east-1.amazonaws.com/
