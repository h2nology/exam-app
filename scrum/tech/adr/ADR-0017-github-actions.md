# ADR-0017: 用 GitHub Actions 做 CI/CD，仓库公开

- 状态：Accepted
- 日期：2026-12-28

## 背景

需要在合并之前自动检查，并把应用发布到三个环境。prod 的发布必须由人批准。CI/CD 不能保存长期有效的云凭证（NFR-SEC-06）。

## 决定

由用户在对话中选择：

- **服务**：GitHub Actions。
- **仓库**：公开。
- **prod 的批准**：使用 GitHub environment 的指定批准人，由用户本人批准。
- **合并**：Story 和晋升都通过 PR。Story 的 PR 由用户逐个批准后，由 agent 合并（2026-12-28 由用户修改，之前是用户合并）；晋升的 PR 由用户合并。
- **云凭证**：用 OIDC 取得短期凭证。每个环境有自己的角色 `exam-<env>-deploy`，只能发布应用。

信任条件使用带有不可变 ID 的仓库名（`owner@id/repo@id`）。2026-07-15 以后创建的仓库，GitHub 默认采用这种格式。

## 考虑过的方案

- **AWS CodePipeline**：自带批准步骤，但要先有云环境才能运行，要多维护一批资源，而且检查结果不能直接显示在 PR 上。
- **私有仓库，手动启动 prod 的发布**：代码不公开。但在 Free、Pro 和 Team 套餐下，私有仓库都不能使用指定批准人。

## 理由

检查结果直接显示在 PR 上，不需要等云环境准备好。公开仓库可以使用指定批准人和分支规则，标准 runner 也免费。

## 放弃了什么

- 任何人都能看到代码、架构、`scrum/` 中的文档和提交历史。题目不放进仓库。
- 只有一名开发者，所以 PR 不要求他人审查，prod 的发布也由发起人自己批准。
- 依赖 GitHub：它发生故障时不能发布，但不影响正在运行的服务。

## 依据的资料（2026-12-28 查阅）

- 指定批准人的套餐限制：https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
- OIDC 的格式：https://docs.github.com/en/actions/reference/security/oidc
- 费用：https://docs.github.com/en/billing/concepts/product-billing/github-actions
