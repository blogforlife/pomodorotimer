# 番茄时钟 · 设计文档

> 本文档集归档了番茄时钟 v2 的全部产品与工程设计决策，供后续升级时参考。
> 最后更新：2026-12-02（三轮产品化 + TypeScript 迁移完成后）。

## 文档索引

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| [features.md](./features.md) | **全部功能清单**（含实现位置索引、快捷键总表） | 查「有没有某功能」先看这 |
| [requirements.md](./requirements.md) | 产品规格原文、三轮交付划分、覆盖矩阵 | 加新功能前先对照 |
| [architecture.md](./architecture.md) | 进程拓扑、IPC 契约、计时引擎、安全模型 | 改主进程/桥/通信时 |
| [data-model.md](./data-model.md) | 五个数据文件、类型体系、持久化纪律 | 改数据结构/迁移时 |
| [ui-design.md](./ui-design.md) | 窗口体系、布局参数、交互约定 | 改界面时 |
| [build-and-release.md](./build-and-release.md) | 打包流水线、命名契约、质量门、已知坑 | 打包/发版时 |
| [roadmap.md](./roadmap.md) | 已完成清单、未做项、升级建议 | 规划下一步时 |

## 项目速览

- **形态**：Electron 45 桌面应用（Windows 优先），Vue 3 渲染层，**全量 TypeScript**
- **代码位置**：`src/main`（主进程）/ `src/preload`（桥）/ `src/renderer`（四个页面）/ `src/shared`（共享类型）
- **数据位置**：`%APPDATA%\番茄时钟\data\`（settings / sessions / tasks / interruptions 四个 JSON）
- **日常命令**：
  ```bash
  npm start           # 开发运行（需纯净 node，见 build-and-release.md）
  npm run typecheck   # vue-tsc 全量类型检查（提交前跑）
  npm test            # vitest 单元测试（17 例）
  npm run installer   # 产出 NSIS 安装包 out/nsis/
  ```
- **关键约束**（改动前务必读）：
  1. 计时引擎住在主进程（渲染进程定时器在窗口隐藏时被节流）
  2. 桥只暴露具名函数，通道名不出 preload；handle 参数必须白名单校验
  3. 数据文件一律原子写（tmp + rename）；productName 改名 = userData 换目录
  4. 打包必须用纯净 node（见 build-and-release.md）
