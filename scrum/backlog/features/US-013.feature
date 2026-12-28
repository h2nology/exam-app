@US-013
Feature: 用邮箱注册账号
  作为考生，我想要用邮箱和密码注册账号，以便把练习和考试记录保存在自己名下，换设备后也能继续。

  Scenario: 验证邮箱后完成注册并自动登录
    Given 邮箱 "tanaka@example.com" 没有注册过
    And 考生已用邮箱 "tanaka@example.com" 和 12 个字符的密码提交注册
    When 考生输入邮件中的验证码
    Then 考生回到首页
    And 页面显示已登录的邮箱 "tanaka@example.com"

  Scenario Outline: 注册页面使用界面的语言
    Given 浏览器的语言是 "<语言>"
    When 考生从首页进入注册页面
    Then 注册页面以 "<语言>" 显示

    Examples:
      | 语言  |
      | zh-CN |
      | ja-JP |
      | en-US |

  Scenario: 密码只有 11 个字符时不能注册
    Given 邮箱 "tanaka@example.com" 没有注册过
    When 考生用邮箱 "tanaka@example.com" 和 11 个字符的密码提交注册
    Then 页面提示密码至少需要 12 个字符
    And 邮箱 "tanaka@example.com" 仍然没有账号

  Scenario: 验证码错误时不能完成注册
    Given 考生已用邮箱 "tanaka@example.com" 和 12 个字符的密码提交注册
    When 考生输入错误的验证码
    Then 页面提示验证码不正确
    And 考生没有登录

  Scenario: 输错验证码后可以重新输入
    Given 考生已用邮箱 "tanaka@example.com" 和 12 个字符的密码提交注册
    And 考生输入过一次错误的验证码
    When 考生输入邮件中的验证码
    Then 页面显示已登录的邮箱 "tanaka@example.com"

  Scenario: 邮箱已经注册过
    Given 邮箱 "sato@example.com" 已有账号
    When 考生用邮箱 "sato@example.com" 和 12 个字符的密码提交注册
    Then 页面提示该邮箱已有账号
    And 邮箱 "sato@example.com" 仍能用原来的密码登录

  Scenario: 没有验证邮箱的账号不能直接登录
    Given 邮箱 "suzuki@example.com" 已提交注册但没有完成验证
    When 考生用邮箱 "suzuki@example.com" 和正确的密码登录
    Then 页面要求输入邮件中的验证码
    And 考生没有登录

  Scenario: 验证邮件包含三种语言
    Given 邮箱 "tanaka@example.com" 没有注册过
    When 考生用邮箱 "tanaka@example.com" 和 12 个字符的密码提交注册
    Then "tanaka@example.com" 收到一封包含验证码的邮件
    And 邮件中有中文、日文和英文的说明
