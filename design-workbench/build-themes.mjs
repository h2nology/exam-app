// 把每个主题的预览构建成一个独立的 HTML 文件，输出到 scrum/design/themes/。
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const root = import.meta.dirname;
const out = path.resolve(root, "../scrum/design/themes");
await mkdir(out, { recursive: true });
// 选定的主题在应用中，没有选中的留在 themes/ 作为记录
const files = [
  path.resolve(root, "../apps/web/src/styles/fresh.css"),
  ...(await readdir(path.join(root, "themes"))).filter((f) => f.endsWith(".css")).map((f) => path.join(root, "themes", f)),
];
await Promise.all(files.map(async (file) => {
  const id = path.basename(file, ".css");
  const result = await build({
    root, logLevel: "warn",
    configFile: path.join(root, "vite.config.ts"),
    plugins: [viteSingleFile()],
    resolve: { alias: { "#theme.css": file } },
    define: { __THEME_ID__: JSON.stringify(id) },
    build: { write: false },
  });
  const html = [result].flat()[0].output.find((o) => o.fileName.endsWith(".html"));
  await writeFile(path.join(out, `${id}.html`), html.source);
  console.log(`${id}.html  ${Math.round(html.source.length / 1024)} KB`);
}));
