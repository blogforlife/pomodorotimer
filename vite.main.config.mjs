import { defineConfig } from 'vite';

// 输出名契约：main.cjs —— 与 package.json "main" 对齐。
// 插件默认按入口文件名生成 [name].cjs（src/main/index.js → index.cjs），
// 而 main/preload 共用 .vite/build/ 输出目录，两个 index.js 会互相覆盖。
// 因此在这里显式固定文件名（写 build.lib 后插件不再自动设置 entry，需一并给出）。
export default defineConfig({
  build: {
    lib: {
      entry: 'src/main/index.js',
      formats: ['cjs'],
      fileName: () => 'main.cjs',
    },
  },
});
