@US-014
Feature: 登录和退出
  作为考生，我想要用注册的邮箱和密码登录，用完后退出，以便在任何设备上继续学习，又不让别人用到我的账号。

  Background:
    Given 邮箱 "sato@example.com" 已有账号

  Scenario: 用正确的邮箱和密码登录
    When 考生用邮箱 "sato@example.com" 和正确的密码登录
    Then 页面显示已登录的邮箱 "sato@example.com"

  Scenario Outline: 邮箱或密码错误时不能登录
    When 考生用邮箱 "<邮箱>" 和密码 "<密码>" 登录
    Then 页面提示邮箱或密码不正确
    And 考生没有登录

    Examples:
      | 邮箱               | 密码                 |
      | sato@example.com   | wrong-password-01    |
      | nobody@example.com | wrong-password-01    |

  Scenario: 连续输错密码后暂时不能登录
    Given 考生用邮箱 "sato@example.com" 连续输错了 10 次密码
    When 考生用邮箱 "sato@example.com" 和正确的密码登录
    Then 页面提示尝试次数过多
    And 考生没有登录

  Scenario: 登录后回到原来要打开的页面
    Given 考生没有登录
    And 考生打开账号页面时被要求登录
    When 考生用邮箱 "sato@example.com" 和正确的密码登录
    Then 考生看到账号页面

  Scenario: 登录后不会跳转到外部网站
    Given 考生打开了一个登录链接，其中指定登录后跳转到 "https://evil.example.com"
    When 考生用邮箱 "sato@example.com" 和正确的密码登录
    Then 考生回到首页

  Scenario Outline: 登录状态保持 30 天
    Given 考生在 <天数> 天前用邮箱 "sato@example.com" 登录过
    When 考生打开账号页面
    Then <结果>

    Examples:
      | 天数 | 结果             |
      | 29   | 考生看到账号页面 |
      | 31   | 页面要求登录     |

  Scenario: 退出后需要重新输入密码
    Given 考生已用邮箱 "sato@example.com" 登录
    And 考生已退出
    When 考生打开账号页面
    Then 页面要求输入邮箱和密码

  Scenario: 退出只影响当前设备
    Given 考生已在手机和 PC 上用邮箱 "sato@example.com" 登录
    When 考生在手机上退出
    Then 手机上显示未登录的首页
    And PC 上仍能打开账号页面
