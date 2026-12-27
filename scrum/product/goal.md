# Product Goal

让备考 AWS 认证的人能用自己熟悉的语言理解题目，同时对照考试语言练习，并通过贴近真实形式的模拟考试判断自己是否准备好。

## 目标用户和差异点

- 面向所有备考 AWS 认证的人，公开提供服务。
- 与现有刷题产品相比，最想做好的一点是**多语言对照**：同一道题可以在中文、日文和英文之间切换。

## 怎样算成功

MVP 达到以下状态时，视为 Product Goal 的第一阶段已实现：

- 考生能从登录开始，完整地做完一次按领域的练习和一次 75 题的模拟考试，并看到各领域得分和逐题解析。
- 每道已发布的题目都能在中、日、英三种语言之间切换。
- 题库管理员能自行录入、导入和发布题目，不需要开发人员介入。

用户数、留存率等运营指标尚未设定。

## 首批认证

AWS Certified Generative AI Developer - Professional（AIP-C01）。以后再增加其他认证，所以认证、领域和组卷规则不应写死为这一门。

模拟考试以官方公布的考试形式为准（2026-12-27 查阅）：

| 项目 | 内容 |
| --- | --- |
| 题数 | 75 题，其中 65 题计分、10 题不计分（考试中不标明哪些不计分） |
| 时长 | 180 分钟 |
| 题型 | 单选（4 个选项中 1 个正确）；多选（5 个以上选项中 2 个以上正确，全部选对才得分） |
| 计分 | 量表分 100～1000，750 分及格；未作答算错，猜错不倒扣；只看总分，不要求每个领域都及格 |
| 官方考试语言 | 英文、日文、韩文、简体中文 |

| 领域 | 计分内容占比 |
| --- | --- |
| 1. Foundation Model Integration, Data Management, and Compliance | 31% |
| 2. Implementation and Integration | 26% |
| 3. AI Safety, Security, and Governance | 20% |
| 4. Operational Efficiency and Optimization for GenAI Applications | 12% |
| 5. Testing, Validation, and Troubleshooting | 11% |

来源：

- https://aws.amazon.com/certification/certified-generative-ai-developer-professional/
- https://docs.aws.amazon.com/aws-certification/latest/ai-professional-01/ai-professional-01.html

官方没有公布每题分值和量表分的换算方法，因此模拟考试只显示正确率和估算结果，不声称等同于真实分数。

## 题目来源

- 由题库管理员手工编写原创题目和解析，在后台逐题录入，或用文件批量导入。
- 不收录 AWS 考试真题或「dump」。

## 平台目标

- 形式：Web 应用，响应式布局。
- 设备：考生页面支持 PC、平板和手机；题库管理后台只保证 PC。
- 浏览器：Chrome、Edge、Safari、Firefox 各自最新的两个主版本。

## 多语言支持

- 题目、解析和界面都支持简体中文、日文和英文。
- 界面语言默认跟随浏览器；浏览器语言不在支持范围内时使用英文。
- 题目语言与界面语言可以分别选择。
- 日期和数字的格式跟随界面语言。
- 以后可能增加语言（例如韩文），增加时不应需要改动题目的数据结构。

## 不做的内容

- 收录真题或 dump
- 原生手机 App
- 付费功能
- 用户投稿题目
- 不登录就能使用的游客模式
