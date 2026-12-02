# 数据模型与持久化

## 一、存储位置

`app.getPath('userData')/data/` = Windows `%APPDATA%\番茄时钟\data\`

- **绝不写安装目录**（Program Files 无写权限、卸载即丢、多用户互踩）。
- `productName` 决定 userData 目录名：**改 productName = 换数据目录**，需做迁移（历史教训：hello-vue → 番茄时钟 时手动搬过一次）。
- 开发版与安装版共用同一 userData（同 productName），数据无缝衔接。

## 二、文件清单

| 文件 | 内容 | 写入时机 | 规模 |
|---|---|---|---|
| `settings.json` | AppSettings（含主题/快捷键/自启/声音） | 保存设置 | 极小 |
| `sessions.json` | SessionRecord[] | 每段计时完成 | 只增，约每年数百 KB |
| `tasks.json` | Task[] | 任务变更/番茄累计 | 小 |
| `interruptions.json` | Interruption[] | 记录打断 | **滚动上限 500 条** |
| `window-state.json` | 主窗/迷你窗位置 | 窗口移动结束 | 极小 |
| `*.corrupted` | 坏文件尸检样本 | 读失败时自动改名 | — |
| （历史）`stats.json` | 旧格式日汇总 | 已迁移至 sessions | 可删 |

## 三、类型体系（`src/shared/types.ts` 为唯一真相源）

```ts
AppSettings  { workMinutes, shortBreakMinutes, longBreakMinutes, longBreakEvery,
               timerMode:'countdown'|'countup', autoStartNext, soundEnabled,
               goalPomodoros, tags[], theme:'light'|'dark'|'system',
               globalHotkeyEnabled, openAtLogin, soundVolume(0~100),
               soundTone:'low'|'mid'|'high' }

SessionRecord{ date, tag, kind:'pomodoro'|'countup', minutes, outcome, taskId|null, at }

Task         { id, title, priority:'high'|'medium'|'low', dueDate|null,
               repeat:'none'|'daily'|'weekly'|'monthly', subtasks[{id,title,done}],
               done, createdAt, pomodoros, minutes }

Interruption { date, at, reason, tag|null, taskId|null }

WindowState  { main?: {x,y} | null, mini?: {x,y} | null }

TimerState / StatsSummary / BackupData($v:1) / ImportResult / WindowApi
```

修改任何结构时三步：改 `types.ts` → 跑 `npm run typecheck` 跟着编译错误修 → 决定是否需要旧数据迁移（见下）。

## 四、持久化纪律（不许降级）

1. **原子写**：`writeFileSync(tmp)` → `renameSync(tmp, target)`。断电只会得到旧文件或新文件。
2. **读坏降级**：解析失败 → 改名 `.corrupted` 留样本 → 用默认值继续（ENOENT 属正常首次运行）。
3. **写失败不崩**：logger.error 后继续运行，日志本身也不能弄挂应用。
4. **显式 utf-8**：所有读写带 `'utf-8'`（本机中文 Windows 控制台编码坑的根治）。

## 五、聚合与累计规则

- **统计现算**：`getStatsSummary()` 每次从 sessions 聚合（今日/周[本周一起]/月/年/近14天/近15周热力/标签/任务），统计页不存盘——永不与原始数据不一致。
- **会话 → 任务累计**：`recordSession` 带 `taskId` 时自动 `accumulateTask`（pomodoro +1 个 🍅，两者都 +minutes）。
- **重复任务语义**：完成（toggleDone）时若 `repeat≠none` → **到期日顺延**（+1 天/周/月）且保持未完成，任务永续；否则置 `done=true`。
- **打断**：独立流水，不产生会话、不计时长。

## 六、迁移模式（升级数据结构时照抄）

1. `load*` 读到旧形状 → 转成新形状 → **立即写新文件**（一次性迁移）。
2. 旧文件保留不删（回滚保险），示例：`stats.json` → `sessions.json` 的迁移在 `loadSessions()` 内完成。
3. 版本号策略：目前未加 `version` 字段；若未来结构复杂化，可在各 JSON 加 `"$v": 2` 首位迁移。

## 六之二、备份文件格式（导出/导入）

单文件 JSON（`番茄时钟备份-YYYY-MM-DD.json`）：

```json
{
  "$v": 1,
  "exportedAt": "ISO 时间",
  "settings": { AppSettings },
  "sessions": [SessionRecord],
  "tasks": [Task],
  "interruptions": [Interruption]
}
```

- **导出**：设置弹窗「数据备份」→ `data:export`（主进程弹保存对话框，路径不经页面）。
- **导入**：`data:import` → 打开对话框 → 50MB 上限 → 结构校验（`$v===1`、数组规模上限、settings 数值字段）→ **覆盖前弹确认框**（显示条数）→ 整体覆盖写盘 → `setConfig({})` 热更新计时配置。
- 语义 = **备份恢复（整体覆盖）**，不做合并去重；升级 `$v` 时在 `validateBackup` 加分支。

## 六之三、MD 数据报告（AI 可读投影）

**定位**：衍生视图，非数据源。权威数据永远是上面的 JSON；MD 删除/丢失可随时重新生成。

- **位置**：打包版 = 安装目录（exe 旁）`数据报告\`；写失败（如未来装进 Program Files）自动回退 `userData\数据报告\`；开发版 = `userData\数据报告\`。
- **文件**：`README.md`（AI 导读：字段语义/数据源位置/文件导航）、`统计报告.md`、`任务清单.md`、`计时记录.md`（近 500 条）、`打断记录.md`（近 200 条）。
- **格式设计**：Markdown 表格 + ISO 日期 + 中文语义标签，为 LLM 阅读优化。
- **刷新时机**：应用启动时 + 任意数据写入后 2 秒去抖 + 设置页「生成 AI 报告」手动触发。
- **实现**：`main/report.ts`（纯渲染）← `store.writeJson` 钩子传数据（单向依赖，无循环）。

## 七、已知取舍

- `sessions.json` 只增不删——个人用量（数年 = 数 MB）无压力；若要归档，可按年切文件（roadmap 有记）。
- 统计为全量扫描聚合——数据量小时毫秒级；若未来上万条，再加按日汇总缓存。
