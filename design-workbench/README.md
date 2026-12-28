# 设计工作台

用真实的 shadcn/ui 组件生成主题预览，以后也用来生成 mockup。这里只放设计用的代码，不是产品代码。

## 使用方法

```bash
pnpm install          # 在仓库根目录执行一次即可
cd design-workbench
pnpm typecheck
pnpm build:themes   # 输出到 scrum/design/themes/<id>.html
```

## 结构

- `../apps/web/src/styles/fresh.css`：选定的主题。应用和工作台共用这一个文件，只在那里修改
- `../apps/web/src/styles/base.css`：Tailwind 和 shadcn/ui 的入口，并把组件的动画时长换成主题的 token，同样共用
- `themes/<id>.css`：没有选中的主题，留作记录
- `src/theme-preview.tsx`：所有主题共用的预览页
- `src/theme-info.ts`：预览页顶部的说明文字
- `src/components/ui/`：用 shadcn CLI 添加的组件

## 对组件的改动

- `table.tsx`：给滚动容器加了 `tabIndex={0}`，让表格在窄屏上可以用键盘滚动

预览页在 dashboard 的沙箱中运行，不能使用 `localStorage`、`sessionStorage` 和 cookie，也不能在运行时请求数据。
