# Sprint 1 代码审查

## US-008 CI/CD 和密钥管理设计

- 审查范围：dev..2a1851a；修正后复查 2a1851a..c974fd5
- 审查者：一个没有参与实现的 agent，负责首次审查和复查
- 结果：critical 0 / major 4（已解决 4）/ minor 12（已解决 12）

| # | 级别 | 位置 | 问题 | 处理 |
| --- | --- | --- | --- | --- |
| 1 | major | scrum/tech/cicd.yaml、cicd.md | 流水线没有手动触发，回退时还要重新通过 CI，新公布的漏洞会挡住回退 | 已修正：增加手动触发，回退时跳过 CI，只接受环境分支上的提交。只涉及设计，流水线在 US-012 中实现时验证 |
| 2 | major | infra/lib/iam-stack.ts、cicd.md | 仓库公开，迁移失败的日志会公开显示，其中可能有邮箱或题目 | 已修正：去掉发布角色读取日志的权限，并写明只显示退出码和日志流名称。权限清单有测试，加回这个权限时会失败 |
| 3 | major | scrum/tech/cicd.md | ECS 自动回退后，只等待稳定会把失败当成成功；冒烟测试没有写内容 | 已修正：写明判断方法和冒烟测试的内容。只涉及设计，在 US-012 中实现时验证 |
| 4 | major | infra/lib/data-stack.ts | 修改标签或说明时，IaC 会把镜像版本改回初始值 | 已修正：参数不由 IaC 创建。测试确认没有 stack 创建它，修正之前测试失败 |
| 5 | minor | infra/README.md | 创建数据库用户后，主用户可能不能再用密码登录 | 已修正：调整顺序，每一步之后检查。Aurora 上的行为在 US-011 中确认 |
| 6 | minor | infra/README.md | 账号中已有 OIDC 提供商或同名资源时，部署会失败 | 已修正：增加部署前的检查 |
| 7 | minor | infra/lib/iam-stack.ts | 发布角色可以在其他环境的集群中运行任务 | 已修正：限定集群，并增加测试 |
| 8 | minor | infra/test/environment.test.ts | 自动回退、不停机、镜像不可变和打标签的条件没有测试 | 已修正：增加 4 项断言，并确认改坏后测试失败 |
| 9 | minor | scrum/tech/cicd.yaml | 检查来源分支时没有排除 fork | 已修正 |
| 10 | minor | scrum/tech/cicd.md | 没有写明怎样允许直接推送到 dev，以及 GitHub 不检查路径 | 已修正 |
| 11 | minor | scrum/tech/cicd.md | openapi.yaml 等文件直接推送时不经过 CI | 已修正：写明必须在 Story 分支上提交 |
| 12 | minor | scrum/tech/architecture/architecture.md | 部署图缺少镜像版本参数和发布路径 | 已修正 |
| 13 | minor | scrum/tech/cicd.md | 发布和 IaC 部署同时进行时，可能退回旧版本 | 已修正：写明不能同时进行 |
| 14 | minor | infra/test/environment.test.ts | 复查：按 README 改为不创建 OIDC 提供商时，测试会失败 | 已修正：测试按设置判断，并确认改为不创建时测试通过 |
| 15 | minor | scrum/tech/cicd.md | 复查：要求在 Story 分支上提交「完成」状态，与验收流程矛盾 | 已修正 |
| 16 | minor | infra/test/environment.test.ts | 复查：集群条件的键写错时，测试发现不了 | 已修正，并确认键写错时测试失败 |

## US-010 远程仓库和 CI 检查

- 审查范围：dev..8377011；修正后复查 8377011..fd9f112
- 审查者：一个没有参与实现的 agent，负责首次审查和复查
- 结果：critical 0 / major 3（已解决 3）/ minor 5（已解决 5）

| # | 级别 | 位置 | 问题 | 处理 |
| --- | --- | --- | --- | --- |
| 1 | major | .github/workflows/ci.yml | 修改 PR 的目标分支后不重新检查来源分支，推送也会产生同名的成功结果，可以绕过晋升顺序 | 已修正：移到单独的 workflow，修改目标分支时重新检查。用实际的 PR 把目标改为 main，确认检查失败 |
| 2 | major | .github/workflows/release.yml | 手动回退接受任何祖先提交，包括没有通过检查的中间提交 | 已修正：只接受在这个分支上成功发布过的版本。脚本在本地测试了 7 种情况；对 GitHub 的实际查询在合并后验证 |
| 3 | major | GitHub 的 dev 规则 | 管理员可以绕过整条规则，所以也能强制推送 | 已修正：分成两条规则，禁止强制推送和删除的规则没有例外。从 GitHub 读回设置确认 |
| 4 | minor | scrum/tech/cicd.md | 新的发布会取代排队中的回退，说明中没有写 | 已修正 |
| 5 | minor | infra/coverage-thresholds.ts、cicd.md | 直接推送阈值的改动不运行 CI；阈值为 0 时不报错 | 已修正：写明要在 Story 分支上提交；低于 80 时报错，已确认 0 和 79 被拒绝 |
| 6 | minor | .github/workflows/release.yml | dev 的 E2E 失败时不保存报告 | 不上传：仓库是公开的，报告可能含有测试账号的登录信息。已写明失败时在本地重新运行 |
| 7 | minor | .github/ | 没有更新 action 版本的方法 | 已修正：增加 Dependabot 设置 |
| 8 | minor | scrum/tech/cicd.md | 复查：打开发布开关之前的运行也算成功，与「成功发布过」的说法不同 | 已修正说明 |

审查之前，第一次在 GitHub 上运行时还发现并修正了两个问题：覆盖率阈值写死，不读取设置；ECR Public 限流使检查失败。

PR 的 CI 中，前端的一个测试有一次失败：默认只等 1 秒，机器较慢时第一次加载会超过。用延迟 1.5 秒的响应重现后，把等待的上限改为 5 秒；断言没有改变。
