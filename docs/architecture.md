# 架构设计

## 一、进程拓扑

```
┌─────────────────────────── 主进程（src/main，Node 环境，单例） ──────────────────────────┐
│  index.ts      生命周期 / 单实例锁 / 状态广播编排                                          │
│  timer.ts      计时引擎（deadline 计时、正倒计时、任务绑定）← 必须住主进程                   │
│  store.ts      四个 JSON 的读写（原子写）                                                  │
│  logger.ts     日志（userData/logs，utf-8）                                               │
│  window.ts     窗口工厂（主窗/弹窗/迷你窗，外链加固，位置记忆）                               │
│  integrations.ts  系统集成（全局快捷键 Ctrl+Alt+T、开机自启，随设置即时生效）                  │
│  report.ts     MD 数据报告投影（安装目录，AI 可读，writeJson 去抖触发）                        │
│  menu.ts / tray.ts   无应用菜单；托盘为常驻入口                                             │
│  ipc/{app,timer,stats,tasks,file,data}.ts   业务域 handle（参数白名单校验）                  │
└──────────────────────────────────┬────────────────────────────────────────────────────┘
                                   │ IPC（invoke/handle 问答 + webContents.send 广播）
┌──────────────────────────────────▼────────────────────────────────────────────────────┐
│  preload/index.ts   桥：只暴露具名函数（WindowApi），通道名不出此层；webUtils 换真实路径        │
└──────────────────────────────────┬────────────────────────────────────────────────────┘
                                   │ contextBridge（纯数据 + 包装函数）
┌──────────────────────────────────▼────────────────────────────────────────────────────┐
│  渲染进程 ×N（每窗口独立）：                                                              │
│    index.html  → main.ts → App.vue（Vue 3，计时主界面）                                   │
│    mini.html   → mini.ts（原生 TS，悬浮计时器）                                            │
│    settings.html / stats.html / tasks.html（原生 TS，模态弹窗）                            │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

设计要点：
- **计时引擎在主进程**：窗口隐藏时 Chromium 会节流渲染进程定时器，放 Vue 里会走时不准。
- **渲染层技术自由**：主界面 Vue，其余页面原生 TS——Electron 不关心。
- **每窗口独立渲染进程**：不共享 JS 状态，同步一律经主进程（快照 + 订阅）。

## 二、IPC 契约（通道清单）

### 模式 A：问答（invoke ↔ handle）
| 通道 | 载荷 | 说明 |
|---|---|---|
| `app:version` | → VersionInfo | |
| `app:quit` | → void | 走 before-quit → isQuitting 流程 |
| `window:control` | action: `minimize\|hide\|close\|settings\|stats\|tasks\|mini` | 白名单枚举 |
| `timer:state/start/pause/toggle/reset/skip/finishSession` | → TimerState | |
| `timer:setTag` / `timer:setActiveTask` | string \| null | |
| `timer:setConfig` | Partial\<AppSettings\> | 数字区间/枚举/布尔/标签数组全部校验；触发系统集成刷新 |
| `stats:get` | → StatsSummary | 现算 |
| `stats:exportCsv` | → 保存路径 \| null | 主进程弹对话框 + CSV 转义 + BOM |
| `stats:recordInterruption` | reason(1~50), tag?, taskId? | |
| `data:export` | → 保存路径 \| null | 备份单文件 JSON |
| `data:import` | → ImportResult \| null | 校验 + 覆盖确认 + 设置热更新 |
| `tasks:list/add/update/delete/toggleDone/addSubtask/toggleSubtask` | Task 相关 | 标题 1~100、枚举、日期格式校验 |
| `file:inspect` | filePath | 扩展名白名单 + 2MB 上限；**不回传路径** |

### 模式 B：广播（send ↔ on）
- `timer:tick`（TimerState）：计时状态变化时发给**所有窗口**（秒级去重）；同时更新窗口标题与托盘 tooltip。
- 新窗口拉起模式：**先 `getState()` 快照，再 `onTick` 订阅增量**。

### 契约纪律
1. 桥只暴露**具名包装函数**，`ipcRenderer.invoke` 本身绝不暴露（防任意通道探测）。
2. 通道名 `域:动作`，集中定义在 `ipc/*` 与 `preload/index.ts`，形状统一在 `shared/types.ts`。
3. handle 的参数来自页面 = 不可信，一律类型 + 白名单校验后才触碰系统能力。

## 三、计时引擎设计（timer.ts）

- **状态机**：`phase: work → shortBreak | longBreak`（每 `longBreakEvery` 个番茄进长休，长休后归零）。
- **计时方式**：倒计时用 `deadline = Date.now() + remainingMs` 差值计算（不漂移）；正计时累计 `elapsedMs`。
- **阶段结束**：自然结束 → 记会话 → 发通知 → 按 `autoStartNext` 决定是否自动开跑；跳过（skip）不记番茄。
- **任务绑定**：`activeTaskId` 存在时，会话写入 `taskId`，`store.accumulateTask` 累计到任务。
- **250ms tick**：emit 按「秒」去重，避免 IPC 打爆。

## 四、窗口体系（window.ts）

| 窗口 | 尺寸 | 特性 | 关闭语义 |
|---|---|---|---|
| 主窗 | 420×700 固定 | frame:false、可拖标题栏 | ✕ = 隐藏到托盘（真退出走托盘/Ctrl+Q） |
| 设置/统计/任务 | 固定 | modal、parent=主窗、frame:false | ✕ = 真关闭 |
| 迷你窗 | 240×116 | alwaysOnTop、skipTaskbar、frame:false | ✕ = 销毁（toggle 重建） |

- **GC 纪律**：所有窗口/托盘引用必须模块级持有，`closed` 时清空。
- **快捷键**（无菜单后由 `before-input-event` 接管，仅应用内）：`Ctrl+T` 开始/暂停、`Ctrl+M` 迷你窗、`Ctrl+Q` 退出。
- **外链加固**（所有窗口）：`setWindowOpenHandler` → http(s) 交 `shell.openExternal` + `action:'deny'`；`will-navigate` 拦截非本地跳转。

## 五、安全模型（改动时的红线）

1. `nodeIntegration:false / contextIsolation:true / sandbox:true`（Electron 默认，不许开倒车）。
2. 系统能力只住主进程；页面只通过桥的具名函数请求。
3. handle 参数白名单（数字区间、枚举、日期正则、字符串长度）。
4. 文件路径：拖放的 `File` 在桥内用 `webUtils.getPathForFile` 换路径，**路径不出桥**，结果不含完整路径。
5. 主进程日志记录一切越权尝试（非法参数、拦截导航、拒绝的文件类型）。
