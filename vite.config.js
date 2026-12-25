import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { cssFinalDedupe } from "./tools/css-dedupe.js";

/* 七日菜店 v3.1 · 多文件构建（PWA 用这个）
   - public/ 里的 manifest、sw.js、icons、art 原样拷到 dist 根目录
   - manualChunks 故意收拢成 3 个包（data / core / ui），不按文件拆碎片；
     插件限制是「文件数 ≤99、总量 ≤50 MiB」，这里通常 20 出头
   - game/ 与 services/ 放进同一个 core 包：两者互相引用（如音效读取对局状态），
     同包可避免跨包循环初始化 */
export default defineConfig({
  base: "./",
  plugins: [tailwindcss(), cssFinalDedupe()],
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("/src/")) return;
          const p = id.replace(/\\/g, "/");
          if (p.includes("/src/data/changelog.js")) return "changelog";
          if (p.includes("/src/data/") || p.includes("/src/data/items.json")) return "data";
          if (p.includes("/src/game/") || p.includes("/src/services/")) return "core";
          /* 共享小面板收进 core，避免为 5–15 KB 的辅助模块多占部署文件名额（dist ≤99） */
          if (p.includes("/src/ui/depth.js") || p.includes("/src/ui/radar.js") || p.includes("/src/ui/lesson-guide.js")) return "core";
          return;
        },
        chunkFileNames: "assets/[name]-[hash].js",
        entryFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]"
      }
    }
  }
});
