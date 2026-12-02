import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

// https://vitejs.dev/config
export default defineConfig({
  // 经典结构：渲染层源码收在 src/renderer/（index.html + src/）
  root: path.join(projectRoot, 'src/renderer'),
  plugins: [vue()],
  build: {
    rollupOptions: {
      // 多页面：主窗 + 迷你悬浮窗 + 设置/统计/任务弹窗
      // ⚠️ 新增页面必须登记于此 —— dev server 会服务未登记页面，打包不会（曾漏 tasks.html 导致打包版空白页）
      input: {
        main: path.join(projectRoot, 'src/renderer/index.html'),
        mini: path.join(projectRoot, 'src/renderer/mini.html'),
        settings: path.join(projectRoot, 'src/renderer/settings.html'),
        stats: path.join(projectRoot, 'src/renderer/stats.html'),
        tasks: path.join(projectRoot, 'src/renderer/tasks.html'),
      },
    },
    // plugin-vite 默认 outDir 相对 root 解析；root 挪家后必须锚回项目根，
    // 才能对上主进程 window.js 里的 loadFile 路径 .vite/renderer/main_window/index.html。
    // main_window 与 forge.config.mjs 中 renderer[].name 保持一致。
    outDir: path.join(projectRoot, '.vite/renderer/main_window'),
    emptyOutDir: false,
  },
});
