@US-009
Feature: 健康检查
  打开首页时能看到服务是否正常，用来证明前端、API 和多语言能一起工作。

  Scenario Outline: 首页用浏览器的语言显示服务正常
    Given 浏览器的语言是 "<语言>"
    When 考生打开首页
    Then 页面显示 "<提示>"

    Examples:
      | 语言  | 提示                    |
      | zh-CN | 服务正常                |
      | ja-JP | サービスは正常です      |
      | en-US | The service is running  |
      | fr-FR | The service is running  |

  Scenario: 首页没有无障碍问题
    When 考生打开首页
    Then 页面符合 WCAG 2.2 AA 的自动检查
