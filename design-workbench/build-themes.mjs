// 把每个主题的预览构建成一个独立的 HTML 文件，输出到 scrum/design/themes/。
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const root = import.meta.dirname;
const out = path.resolve(root, "../scrum/design/themes");
await mkdir(out, { recursive: true });
const ids = (await readdir(path.join(root, "themes"))).filter((f) => f.endsWith(".css")).map((f) => f.slice(0, -4));
await Promise.all(ids.map(async (id) => {
  const result = await build({
    root, logLevel: "warn",
    configFile: path.join(root, "vite.config.ts"),
    plugins: [viteSingleFile()],
    resolve: { alias: { "#theme.css": path.join(root, "themes", `${id}.css`) } },
    define: { __THEME_ID__: JSON.stringify(id) },
    build: { write: false },
  });
  const html = [result].flat()[0].output.find((o) => o.fileName.endsWith(".html"));
  await writeFile(path.join(out, `${id}.html`), html.source);
  console.log(`${id}.html  ${Math.round(html.source.length / 1024)} KB`);
}));
