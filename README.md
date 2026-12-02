# 🍅 番茄时钟（Pomodoro Timer）

> Electron 桌面端番茄工作法计时器：**计时、任务、统计**三件套打通——既能做专注管理，也能当跑步 / 带娃 / 剪辑这类日常计时器用。数据本地持久化，附带 AI 可读的 Markdown 报告。

## ✨ 功能特性

**⏱ 计时核心**
- 经典番茄循环（25 分专注 + 5 分短休，4 轮后长休），全部时长可自定义
- 预设一键切换：经典 25/5、52/17、自由计时
- **倒计时 / 正计时**双模式（正计时适合跑步、带娃等开放计时）
- 自动连续（可关）、暂停 / 跳过 / 重置、阶段铃声 + 系统通知、标签分类

**☰ 任务 & 待办**
- 待办清单：优先级、子任务、重复任务（完成自动顺延）、截止日期（过期标红）、行内编辑
- **▶ 一键从任务启动番茄**，该任务累计消耗的 🍅 / 分钟自动记账
- 每日番茄目标 + 进度条

**📊 统计与数据**
- 日 / 周 / 月 / 年报表，近 14 天趋势
- 坚持**热力图**（近 15 周）、时间分布**饼图**、标签分析、任务投入榜
- **打断记录**（一键记录原因，复盘时间去向）
- CSV 报表导出（Excel 友好）；数据备份 / 恢复；**AI 可读 Markdown 报告**自动生成

**🖥 桌面体验**
- 无边框紧凑主窗 + 设置 / 统计 / 任务模态弹窗 + 置顶迷你悬浮窗
- 深色模式（浅 / 深 / 跟随系统）、窗口位置记忆
- 托盘常驻（实时进度、快捷控制）、全局快捷键 `Ctrl+Alt+T` 唤回、开机自启

## 🛠 技术栈

| 层 | 技术 |
|---|---|
| 桌面框架 | Electron 45 |
| 渲染层 | Vue 3 + Vite 8 |
| 语言 | TypeScript（全量，vue-tsc 严格检查） |
| 测试 | Vitest（28 用例：计时状态机 / 持久化 / UI 冒烟 / 构建守卫） |
| 打包 | Electron Forge（打包）+ electron-builder（NSIS 向导安装器）+ 自研瘦身（-82MB） |

## 🚀 快速开始

```bash
# 环境：Node 20+（Windows 已完整验证）
npm install

npm start           # 开发运行（HMR）
npm run typecheck   # 类型检查
npm test            # 单元测试
npm run installer   # 产出 NSIS 安装包 → out/nsis/
```

## 📁 项目结构

```
src/
├── main/            # 主进程：计时引擎、窗口工厂、持久化、日志、报告、系统集成
│   └── ipc/         # 业务域 IPC（app / timer / stats / tasks / data，参数白名单校验）
├── preload/         # 桥：contextBridge 具名能力白名单
├── renderer/        # 渲染层：主窗（Vue）+ 迷你窗 / 设置 / 统计 / 任务（原生 TS）
└── shared/          # 全链路共享类型契约（types.ts）
tests/               # vitest 用例与测试替身
docs/                # 设计文档（功能清单 / 架构 / 数据模型 / 构建发布 / 路线图）
tools/               # 图标生成、打包瘦身脚本
```

## 📖 文档

| 文档 | 内容 |
|---|---|
| [docs/features.md](docs/features.md) | 全部功能清单（含实现位置索引、快捷键总表） |
| [docs/architecture.md](docs/architecture.md) | 进程拓扑、IPC 契约、计时引擎与安全模型 |
| [docs/data-model.md](docs/data-model.md) | 数据文件、类型体系、持久化纪律、备份格式 |
| [docs/build-and-release.md](docs/build-and-release.md) | 打包流水线、命名契约、排障备忘 |
| [docs/roadmap.md](docs/roadmap.md) | 已完成 / 未做项与升级建议 |

## 💾 数据与隐私

- 所有数据（设置 / 计时会话 / 任务 / 打断）存储于本机 `%APPDATA%\番茄时钟\`，**不上传任何服务器**
- 原子写防损坏、坏文件自动留档、重启 / 重装不丢
- 一键备份导出 / 恢复（单文件 JSON）；自动生成 AI 可读的 Markdown 报告（衍生视图，随时可重新生成）

## 📄 License

[MIT](LICENSE) © 2026 blogforlife
