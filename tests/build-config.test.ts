// 回归测试：所有渲染层页面必须登记进 Vite 多页入口。
// 背景：tasks.html 曾漏登记 —— dev server 照常服务，打包版 ERR_FILE_NOT_FOUND 空白页。
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(__dirname, '..');

async function loadInputKeys(): Promise<Record<string, string>> {
  const mod = await import('../vite.renderer.config.mjs');
  return (mod.default as { build: { rollupOptions: { input: Record<string, string> } } }).build.rollupOptions.input;
}

describe('渲染层多页入口登记', () => {
  it('src/renderer 下的每个 html 都已登记进 vite input', async () => {
    const input = await loadInputKeys();
    const htmlFiles = fs
      .readdirSync(path.join(projectRoot, 'src/renderer'))
      .filter((f) => f.endsWith('.html'));
    const registered = Object.values(input).map((p) => path.basename(p));
    for (const name of htmlFiles) {
      expect(registered, `页面 ${name} 未登记进 vite.renderer.config.mjs 的 input`).toContain(name);
    }
  });

  it('登记的每个入口文件真实存在', async () => {
    const input = await loadInputKeys();
    for (const [name, file] of Object.entries(input)) {
      expect(fs.existsSync(file), `input.${name} 指向的文件不存在: ${file}`).toBe(true);
    }
  });
});
