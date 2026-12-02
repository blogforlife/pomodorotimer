import { defineConfig } from 'vite';

// 输出名契约：preload.cjs —— 与 window.js 里的 path.join(__dirname, 'preload.cjs') 对齐。
// 同 main：覆盖插件默认的 [name].cjs 命名，避免与 main.cjs 撞名。
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'preload.cjs',
        chunkFileNames: 'preload-[name].cjs',
        assetFileNames: 'preload-[name].[ext]',
      },
    },
  },
});
