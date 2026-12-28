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
