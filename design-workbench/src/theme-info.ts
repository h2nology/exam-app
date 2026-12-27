export type ThemeInfo = { name: string; tagline: string; why: string; motion: [string, string, string]; ease: [string, string] };

export const themes: Record<string, ThemeInfo> = {
  spark: {
    name: "跃动",
    tagline: "圆润、明亮，答对时有轻微的弹跳反馈",
    why: "用明亮的紫色作主色，配大圆角、柔和投影和圆体西文，让每天刷题像在完成一个个小目标。间距最宽松，手机上单手点选更容易。动画略带回弹，成就感最强；代价是一屏显示的内容较少，后台表格稍显松散。",
    motion: ["180ms", "240ms", "300ms"],
    ease: ["略带回弹", "加速离开"],
  },
  fresh: {
    name: "清新进阶",
    tagline: "干净、平整，用进度和完成标记带来成就感",
    why: "用青绿色作主色，以留白和细线区分层次，几乎不用投影，注意力留给题目本身。适合连续 180 分钟的模拟考试，也适合信息较多的题库管理。动画平顺、没有回弹；代价是活泼感比另外两个弱。",
    motion: ["150ms", "200ms", "260ms"],
    ease: ["快速到位后缓停", "加速离开"],
  },
  pop: {
    name: "闯关卡片",
    tagline: "粗线条、硬投影，像翻一叠闯关卡片",
    why: "用深墨色线条、奶油底色和蓝、黄强对比，把每道题做成一张实体卡片，个性最鲜明，也最容易被记住。间距最紧凑，对比度高。动画短促干脆；代价是装饰感较强，长时间阅读可能不如另外两个安静。",
    motion: ["150ms", "180ms", "220ms"],
    ease: ["干脆到位", "加速离开"],
  },
};
