# 构建、打包与发布

## 一、流水线总览

```bash
npm run typecheck    # vue-tsc 全量类型检查（提交前必跑）
npm start            # 开发（Vite 原地编译 TS）
npm run installer    # 发布 = 打包 + 瘦身 + NSIS 安装器
```

`installer` = 三段：
```
electron-forge package                                  # ① 打包应用本体（含 fuses、asar）
node tools/trim-dist.mjs out/番茄时钟-win32-x64 --aggressive  # ② 瘦身（-82MB）
electron-builder --win nsis --prepackaged out/番茄时钟-win32-x64  # ③ 向导式安装器
```

产物：`out/nsis/番茄时钟 Setup 1.0.0.exe`（约 98MB）；免安装版在 `out/番茄时钟-win32-x64/`。

## 二、⚠️ 运行环境约束（最重要的一条）

**打包必须用纯净 node**（fnm）：

```powershell
$nodeDir = 'C:\Users\moonl\AppData\Roaming\fnm\node-versions\v24.22.2\installation'
$env:PATH = $nodeDir + ';' + $env:PATH
$env:TEMP = '<项目>\.pack-tmp'; $env:TMP = $env:TEMP   # 临时目录挪出 %TEMP% 更稳
& "$nodeDir\node.exe" '<npm-cli.js>' run installer
```

原因：本机 Xiaomi MiMo 自带 node 是 **Electron 改版**（asar 虚拟文件系统劫持 `fs.cp/fs.rm`），会让 @electron/packager 报 `EBUSY / EPERM / Invalid package`。这是历史排障的核心结论，换纯净 node 后一次通过。

## 三、命名契约（改名前必读）

| 名字 | 位置 | 当前值 | 影响 |
|---|---|---|---|
| npm name | package.json | `pomodoro-clock` | 必须 ascii（npm 限制） |
| productName | package.json | `番茄时钟` | userData 目录名 + 显示名 |
| packagerConfig.name | forge.config.mjs | `番茄时钟` | **EXE 文件名** + 输出目录 |
| build.win.executableName | package.json | `番茄时钟` | NSIS 快捷方式指向的 exe 名 |

**对齐铁律**：`packagerConfig.name` ≡ `executableName` ≡ `productName`，三者不一致 = 快捷方式断链（踩过：快捷方式指向 `番茄时钟.exe` 而 exe 叫 `hello-vue.exe`，双击无反应）。改 productName 还要迁移 userData。

## 四、瘦身策略（tools/trim-dist.mjs）

| 项 | 大小 | 策略 |
|---|---|---|
| locales/ 55 国语言包 | 49MB | 只留 zh-CN / zh-TW / en-US |
| vk_swiftshader.dll + vulkan-1.dll | 6MB | 默认删（无 WebGL） |
| dxcompiler.dll + d3dcompiler_47.dll | 29MB | `--aggressive` 删（无 3D/着色器需求） |
| hello-vue/番茄时钟.exe 本体 | 239MB | **Electron 地板价**，删不动 |
| LICENSES.chromium.html | 5MB | 保留（开源许可，再发布必须带） |

若日后引入 WebGL 图表（如 echarts-gl）出现渲染异常：从 installer 命令去掉 `--aggressive`。压缩已用 NSIS `compression: maximum`。

## 五、NSIS 安装器配置（package.json `build.nsis`）

- `oneClick: false`：向导模式（欢迎 → 选目录 → 安装 → 完成）
- `perMachine: false`：装到 `%LOCALAPPDATA%\Programs\番茄时钟`，免管理员
- `allowToChangeInstallationDirectory: true`：可改安装路径（已验证可用）
- `createDesktopShortcut / createStartMenuShortcut` + `shortcutName: 番茄时钟`
- 未签名：SmartScreen 会提示「未知发布者」，正式发布需代码签名证书

## 六、已知坑（排障备忘）

1. **EPERM rename 瞬时锁**（packager 复制模板时被杀软扫描锁住）→ 清 `%TEMP%\electron-packager`（或 `.pack-tmp`）重试，通常一次即过。
2. **node_modules 补丁**：`@electron/packager/dist/platform.js` 有两处本地补丁（removeDefaultApp 容错、move() EPERM 回退）——纯净 node 下非必需，`npm i` 重装后如复发按此思路打回。
3. **PowerShell 写 JSON 带 BOM** → `JSON.parse` 炸；用 `[IO.File]::WriteAllText(..., UTF8Encoding($false))` 无 BOM 写。
4. **vue-tsc 3.x 不兼容 TypeScript 7** → 锁 `typescript@5.9.3`。
5. **TS 构建产物命名**：plugin-vite 按入口 basename 生成 `[name].cjs`，main/preload 共用 `.vite/build/`——已在 vite.main/preload.config.mjs 固定 `main.cjs`/`preload.cjs`（见配置注释）。
6. **新页面必须登记 vite 多页入口**（`vite.renderer.config.mjs` 的 `input`）：dev server 会服务未登记的 html，**打包版直接 ERR_FILE_NOT_FOUND 空白页**（tasks.html 曾漏登记）。已有回归测试 `tests/build-config.test.ts` 守住。
7. **`Array buffer allocation failed`（打包时）**：系统提交内存不足（resedit 需瞬时分配数百 MB 解析 238MB 的 EXE）。关几个大应用后重试即可，非代码问题。
8. **PowerShell 写 JSON 带 BOM** → `JSON.parse` 炸；用 `[IO.File]::WriteAllText(..., UTF8Encoding($false))` 无 BOM 写。

## 七、质量门（测试与 CI）

- **单元测试**：`npm test`（vitest，17 用例 / 300ms）。`tests/timer.test.ts` 锁计时状态机（番茄轮转/自动连续/跳过语义/正计时/任务累计），`tests/store.test.ts` 锁持久化纪律（原子写/坏文件留档/旧格式迁移/备份校验/位置存取）。
  - electron 模块用 `tests/mocks/electron.ts` 替身；userData 走 `TEST_USER_DATA` 环境变量（跨 `vi.resetModules` 稳定，这是踩过的坑）。
- **pre-commit**：`.githooks/pre-commit` 跑 typecheck + test；`git config core.hooksPath .githooks`（`npm install` 的 prepare 脚本自动设置）。
- **GitHub Actions**：`.github/workflows/ci.yml`，windows + ubuntu 双平台，`npm ci → typecheck → test`。

## 八、版本发布流程（建议）

1. `npm run typecheck` → 提交
2. 升 `package.json` version
3. `npm run installer`
4. 冒烟：跑 `out/番茄时钟-win32-x64/番茄时钟.exe` 看日志（`%APPDATA%\番茄时钟\logs\`）
5. 分发 `out/nsis/番茄时钟 Setup <ver>.exe`（后续接自动更新见 roadmap）
