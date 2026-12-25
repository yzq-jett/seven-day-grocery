import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import fs from "node:fs";
import path from "node:path";

/* 七日菜店 v3.0 · 单文件构建（npm run build:single）
   产出 dist-single/index.html，双击即可玩。
   ⚠ 单文件版不支持 PWA / Service Worker：file:// 下浏览器本就不注册 SW，
     且内联产物没有独立的 sw.js / manifest / icons / art 目录。
   构建时会把 art/scenes/*.svg 与 art/items/*.svg 换成 data URI，保证断网、无同目录资源也能出图。 */

function inlineSceneArt() {
  return {
    name: "qcr-inline-scene-art",
    enforce: "pre",
    renderChunk(code) {
      return code.replace(/(["'])\.\/art\/scenes\/([a-z-]+)\.svg\1/g, (_m, _q, key) => {
        const svgPath = path.resolve("public/art/scenes", key + ".svg");
        if (!fs.existsSync(svgPath)) throw new Error("缺少场景图：" + svgPath);
        return "'data:image/svg+xml;base64," + fs.readFileSync(svgPath).toString("base64") + "'";
      }).replace(/(["'])\.\/art\/items\/([a-zA-Z0-9_-]+)\.svg\1/g, (_m, _q, id) => {
        const svgPath = path.resolve("public/art/items", id + ".svg");
        if (!fs.existsSync(svgPath)) throw new Error("缺少货品插画：" + svgPath);
        return "'data:image/svg+xml;base64," + fs.readFileSync(svgPath).toString("base64") + "'";
      });
    }
  };
}

export default defineConfig({
  base: "./",
  publicDir: false,   // 单文件版不需要 manifest / sw / icons / art 目录
  plugins: [
    tailwindcss(),
    viteSingleFile({ removeViteModuleLoader: true }),
    inlineSceneArt(),
    {
      name: "qcr-single-marker",
      transformIndexHtml(html) {
        return html.replace(
          "</head>",
          '<meta name="qcr-single" content="1">\n<!-- 单文件版：JS/CSS/场景图/货品插画已内联；不支持 PWA / Service Worker -->\n</head>'
        );
      }
    }
  ],
  build: {
    outDir: "dist-single",
    emptyOutDir: true,
    target: "es2020",
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      output: { inlineDynamicImports: true }
    }
  }
});
