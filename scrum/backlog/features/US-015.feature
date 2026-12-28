@US-015
Feature: 只有题库管理员能进入管理后台
  作为题库管理员，我想要只有管理员账号才能进入管理后台，以便题库不会被考生或外人查看和改动。

  Background:
    Given 题库管理员 "admin@example.com" 已有账号并绑定了身份验证器 App

  Scenario: 管理员用验证码登录
    Given 管理员已输入邮箱 "admin@example.com" 和正确的密码
    When 管理员输入身份验证器 App 的验证码
    Then 管理员看到管理后台首页
    And 页面显示已登录的邮箱 "admin@example.com"

  Scenario: 验证码错误时不能进入
    Given 管理员已输入邮箱 "admin@example.com" 和正确的密码
    When 管理员输入错误的身份验证器验证码
    Then 页面提示验证码不正确
    And 管理员没有登录

  Scenario: 新管理员第一次登录时绑定身份验证器
    Given 运维者刚为 "new-admin@example.com" 创建了管理员账号
    And 新管理员已用临时密码登录并设置了新密码
    When 新管理员绑定身份验证器 App
    Then 管理员看到管理后台首页

  Scenario: 没有登录时要求管理员登录
    Given 没有人在这个浏览器中登录
    When 打开管理后台
    Then 页面要求用管理员账号登录

  Scenario: 考生打开管理后台时要求管理员登录
    Given 考生已用邮箱 "sato@example.com" 登录
    When 打开管理后台
    Then 页面要求用管理员账号登录

  Scenario: 考生账号不能登录管理后台
    Given 邮箱 "sato@example.com" 只有考生账号
    When 考生在管理员的登录页面输入邮箱 "sato@example.com" 和正确的密码
    Then 页面提示邮箱或密码不正确

  Scenario: 考生的登录凭证不能用于管理接口
    Given 考生已用邮箱 "sato@example.com" 登录
    When 考生用自己的登录凭证直接请求管理接口
    Then 请求被拒绝
    And 返回的内容不包含管理数据

  Scenario Outline: 管理员的登录状态保持 12 小时
    Given 管理员 "admin@example.com" 在 <小时> 小时前登录过
    When 打开管理后台
    Then <结果>

    Examples:
      | 小时 | 结果                       |
      | 11   | 管理员看到管理后台首页     |
      | 13   | 页面要求用管理员账号登录   |

  Scenario: 管理员退出不影响考生登录
    Given 同一个浏览器中已登录管理员 "admin@example.com" 和考生 "sato@example.com"
    When 管理员退出
    Then 打开管理后台时要求用管理员账号登录
    And 考生 "sato@example.com" 仍处于登录状态

  Scenario: 管理员登录留下审计记录
    When 管理员 "admin@example.com" 登录管理后台
    Then 审计日志中有一条该管理员的登录记录
    And 记录中有登录的时间
