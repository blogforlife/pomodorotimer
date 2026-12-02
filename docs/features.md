# 功能清单（Feature Inventory）

> 番茄时钟 v2 全部功能的权威清单，含实现位置索引，供后续升级时对照。
> 覆盖：三轮产品化交付 + 四批优化。最后更新：2026-12-02。

## 一、计时核心

| 功能 | 说明 | 实现位置 |
|---|---|---|
| 经典番茄循环 | 25 分专注 + 5 分短休，4 轮后自动长休（全部可配） | `main/timer.ts` finishPhase |
| 预设一键切换 | 经典 25/5、52/17（52 工作 + 17 休息）、自由计时 | `renderer/settings.html` 预设按钮 |
| 自定义时长 | 专注 1~180 / 短休 1~60 / 长休 1~120 / 长休周期 1~8 | `timer.ts` + IPC 白名单校验 |
| 双计时模式 | **倒计时**（番茄）/ **正计时**（跑步、带娃等开放计时） | `AppSettings.timerMode` |
| 自动连续 | 阶段结束自动开始下一轮，可关闭 | `AppSettings.autoStartNext` |
| 控制操作 | 开始 / 暂停 / 跳过 / 重置 / 完成（正计时手动记账） | `timer.ts` + 主界面按钮 |
| 阶段提醒 | 系统通知 + 提示音 | `Notification` + `App.vue` beep |
| 提示音可配 | 音量 0~100、音调低/中/高三档、总开关 | `AppSettings.soundVolume/soundTone/soundEnabled` |
| 标签分类 | 每段计时打标签（默认 5 个，可编辑），计入统计 | `AppSettings.tags` + `timer:setTag` |
| 每日目标 | 目标番茄数 0~24（0=不设），主界面进度条 | `AppSettings.goalPomodoros` |
| 不漂移计时 | deadline 差值计算，窗口隐藏不受影响（引擎住主进程） | `timer.ts` ensureTicker |

## 二、任务待办

| 功能 | 说明 | 实现位置 |
|---|---|---|
| 待办清单 | 标题快捛建（回车/按钮） | `tasks.html` + `ipc/tasks.ts` |
| 优先级 | 高 / 中 / 低 三色徽章 | `Task.priority` |
| **行内编辑** | ✎ 改标题 / 优先级 / 截止日期 / 重复 | `renderer/tasks.ts` 编辑态 |
| 子任务 | 点标题展开，勾选 / 回车添加 | `Task.subtasks` |
| 重复任务 | 每天 / 每周 / 每月——**完成即顺延到期日**，永续待办 | `store.ts` toggleTaskDone |
| 截止日期 | 过期标红加粗 | `Task.dueDate` |
| 任务绑定番茄 | ▶ 一键绑定并开始计时，🍅/分钟自动累计到任务 | `timer:setActiveTask` + `accumulateTask` |
| 主界面任务徽章 | 🎯 当前任务显示，可 ✕ 解绑 | `App.vue` active-task |
| 删除 | ✕ 删除任务 | `tasks:delete` |

## 三、统计与数据

| 功能 | 说明 | 实现位置 |
|---|---|---|
| 报表 | 今日 / 本周（周一起）/ 本月 / 今年：时长 + 番茄数 | `store.ts` getStatsSummary |
| 坚持热力图 | 近 15 周 × 7 天，五级色阶，悬停看明细 | `stats.ts` renderHeat |
| 时间分布饼图 | SVG 环形图按标签分色 + 图例百分比 | `stats.ts` renderDonut |
| 标签分析 | 各标签时长/段数 | `byTag` 聚合 |
| 任务投入榜 | 各任务 🍅 数与分钟数 | `byTask` 聚合 |
| 打断记录 | 主界面一键记录（4 个预设原因 + 自定义），今日/总数/最近 15 条 | `interruptions.json` + `⚠ 打断` |
| 近 14 天趋势 | 条形图 | `days` 聚合 |
| **CSV 报表导出** | 全部会话明细，UTF-8 BOM（Excel 中文友好）、字段转义 | `ipc/stats.ts` stats:exportCsv |
| **AI 可读 MD 数据报告** | 安装目录 `数据报告\` 自动生成 5 个 MD（导读/统计/任务/计时/打断），数据变更 2 秒去抖刷新 + 启动生成 + 手动按钮；写失败回退 userData | `main/report.ts` |
| 统计现算 | 统计不落盘，每次从 sessions 聚合，永不与原始数据矛盾 | `getStatsSummary` |

## 四、界面与交互

| 功能 | 说明 | 实现位置 |
|---|---|---|
| 无边框主窗 | 420×700 固定（不可缩放/最大化），自绘标题栏 | `window.ts` createWindow |
| 标题栏按钮 | 最小化 / ✕ 关闭到托盘（带提示） | `window:control` IPC |
| 圆环计时 | 阶段配色徽章 + 等宽数字 + 进度环 | `App.vue` |
| 三个模态弹窗 | ⚙ 设置 / 📊 统计 / ☰ 任务（单例聚焦，frame:false） | `window.ts` openPanel |
| 迷你悬浮窗 | 240×116 置顶、不占任务栏、可拖拽、进度条、▶⏭✕ | `mini.html` |
| **深色模式** | 浅色 / 深色 / 跟随系统，CSS 变量主题（14 token） | `theme.ts` + `index.css` |
| **窗口位置记忆** | 主窗/迷你窗记住位置，换分辨率钳制回可见区 | `window-state.json` + `restorePos` |
| 无应用菜单 | 能力入口 = 界面按钮 / 托盘 / 快捷键 | `menu.ts` setApplicationMenu(null) |
| 托盘常驻 | tooltip 实时进度、控制菜单、唤回/退出 | `tray.ts` |
| 快捷键 | 应用内：`Ctrl+T` 开始暂停 / `Ctrl+M` 迷你窗 / `Ctrl+Q` 退出 | `before-input-event` |
| **全局快捷键** | `Ctrl+Alt+T` 唤回主窗（设置开关，退出自动释放） | `integrations.ts` |

## 五、系统集成

| 功能 | 说明 | 实现位置 |
|---|---|---|
| 系统通知 | 阶段结束 / 记录会话 / 导出成功 | `Notification` |
| 系统对话框 | 保存/打开/确认（备份、CSV、拖放检查） | `dialog`（主进程） |
| **开机自启** | 设置开关 | `app.setLoginItemSettings` |
| 外链拦截 | http(s) 交系统浏览器，应用内永不开新窗 | `setWindowOpenHandler` |
| 单实例 | 双开唤回而非重复启动 | `requestSingleInstanceLock` |
| 关窗隐藏 | ✕ 隐藏到托盘继续计时，真退出走托盘/Ctrl+Q | `close` 拦截 + `isQuitting` |

## 六、数据安全与备份

| 功能 | 说明 | 实现位置 |
|---|---|---|
| 持久化 | 设置/会话/任务/打断/窗口位置 五类 JSON，`%APPDATA%\番茄时钟\` | `store.ts` |
| 原子写 | tmp + rename，断电不写坏 | `writeJson` |
| 坏文件留档 | 读失败 → `.corrupted` 留样本 + 默认值降级 | `readJson` |
| 旧格式迁移 | `stats.json` → `sessions.json` 自动迁移 | `loadSessions` |
| **备份导出/导入** | 单文件 JSON（`$v:1` 版本化），导入前结构校验 + 覆盖确认 + 设置热更新 | `data:export/import` |
| 显式 UTF-8 | 全部读写带编码声明（根治中文乱码） | 全库 |

## 七、工程质量

| 项 | 说明 |
|---|---|
| 全量 TypeScript | 20+ 文件，`shared/types.ts` 契约（含 WindowApi 全局类型），vue-tsc 0 错误 |
| 单元测试 | vitest 17 例：计时状态机 + 持久化纪律（`npm test`，300ms） |
| pre-commit | `.githooks`：typecheck + test（`npm install` 自动启用） |
| CI | GitHub Actions，Windows + Ubuntu 双平台 |
| 日志 | userData/logs 按天分文件，级别过滤（LOG_LEVEL），页面 console 回传 |
| 打包 | Forge + trim-dist（-82MB）+ NSIS 向导安装器（约 98MB） |
| 安全模型 | 通道白名单、handle 参数校验、路径不出桥、外链拦截 |

## 八、键盘快捷键总表

| 快捷键 | 作用 | 范围 |
|---|---|---|
| `Ctrl+T` | 开始 / 暂停 | 应用内 |
| `Ctrl+M` | 打开/关闭迷你窗 | 应用内 |
| `Ctrl+Q` | 退出应用 | 应用内 |
| `Ctrl+Alt+T` | 唤回主窗口 | **全局**（设置开关） |
