# 设计工作台

用真实的 shadcn/ui 组件生成主题预览，以后也用来生成 mockup。这里只放设计用的代码，不是产品代码。

## 使用方法

```bash
cd design-workbench
pnpm install
pnpm typecheck
pnpm build:themes   # 输出到 scrum/design/themes/<id>.html
```

## 结构

- `themes/<id>.css`：主题文件，shadcn/ui 的 CSS 变量格式，应用会原样使用选定的那一个
- `src/index.css`：Tailwind 和 shadcn/ui 的入口，并把组件的动画时长换成主题的 token
- `src/theme-preview.tsx`：所有主题共用的预览页
- `src/theme-info.ts`：预览页顶部的说明文字
- `src/components/ui/`：用 shadcn CLI 添加的组件

## 对组件的改动

- `table.tsx`：给滚动容器加了 `tabIndex={0}`，让表格在窄屏上可以用键盘滚动

预览页在 dashboard 的沙箱中运行，不能使用 `localStorage`、`sessionStorage` 和 cookie，也不能在运行时请求数据。
