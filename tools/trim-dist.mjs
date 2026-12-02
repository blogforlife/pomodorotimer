// 打包产物瘦身：删除 Electron 运行时里用不到的文件。
// 用法: node tools/trim-dist.mjs <打包目录> [--aggressive]
//   默认：语言包只留 zh-CN/en-US/zh-TW，删软件 Vulkan（无 WebGL 场景安全）
//   --aggressive: 额外删着色器编译器 dll（无 3D/CSS 着色器需求时安全；若日后上
//   WebGL 图表（如 echarts-gl）出现渲染异常，从 npm run installer 命令里去掉该开关即可）
import fs from 'node:fs';
import path from 'node:path';

const [dir, ...flags] = process.argv.slice(2);
const aggressive = flags.includes('--aggressive');
if (!dir || !fs.existsSync(dir)) {
  console.error('用法: node tools/trim-dist.mjs <打包目录> [--aggressive]');
  process.exit(1);
}

const KEEP_LOCALES = new Set(['zh-CN.pak', 'en-US.pak', 'zh-TW.pak']);
const SAFE_DROPS = ['vk_swiftshader.dll', 'vulkan-1.dll'];
const AGGRESSIVE_DROPS = ['dxcompiler.dll', 'd3dcompiler_47.dll'];

let savedBytes = 0;

function drop(target) {
  try {
    const stat = fs.statSync(target, { throwIfNoEntry: false });
    if (!stat) return;
    savedBytes += stat.size;
    fs.rmSync(target, { recursive: true, force: true });
    console.log(`  已删除 ${path.relative(dir, target)} (${(stat.size / 1024 / 1024).toFixed(1)} MB)`);
  } catch (err) {
    console.warn(`  跳过 ${target}: ${err.message}`);
  }
}

console.log(`瘦身 ${dir}${aggressive ? '（aggressive）' : ''}`);

// 1) 语言包
const localesDir = path.join(dir, 'locales');
if (fs.existsSync(localesDir)) {
  for (const name of fs.readdirSync(localesDir)) {
    if (!KEEP_LOCALES.has(name)) drop(path.join(localesDir, name));
  }
}

// 2) 软件 Vulkan / 着色器编译器
for (const name of SAFE_DROPS) drop(path.join(dir, name));
if (aggressive) for (const name of AGGRESSIVE_DROPS) drop(path.join(dir, name));

console.log(`共节省 ${(savedBytes / 1024 / 1024).toFixed(1)} MB`);
