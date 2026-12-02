import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { BackupData } from '../shared/types';
import { APP_FEATURES } from '../shared/types';
import { logger } from './logger';

// MD 数据报告：面向 AI/LLM 阅读的衍生视图（源数据仍是 %APPDATA% 的 JSON）。
// 打包版写到安装目录（exe 旁）的 数据报告\；写失败自动回退 userData。

export function resolveReportDir(): string {
  if (app.isPackaged) return path.join(path.dirname(process.execPath), '数据报告');
  return path.join(app.getPath('userData'), '数据报告');
}

function mdTable(headers: string[], rows: string[][]): string {
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  return [
    `| ${headers.map(esc).join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.map(esc).join(' | ')} |`),
  ].join('\n');
}

function renderAll(data: BackupData): Record<string, string> {
  const now = new Date().toISOString();
  const done = data.sessions.filter((s) => s.outcome === 'done');
  const sum = (rows: typeof data.sessions) => rows.reduce((a, s) => a + s.minutes, 0);

  const taskById = Object.fromEntries(data.tasks.map((t) => [t.id, t.title]));

  // —— 统计报告 ——
  const today = now.slice(0, 10);
  const todays = done.filter((s) => s.date === today);
  const byTag: Record<string, number> = {};
  const byTask: Record<string, number> = {};
  for (const s of done) {
    byTag[s.tag] = (byTag[s.tag] ?? 0) + s.minutes;
    if (s.taskId) byTask[taskById[s.taskId] ?? s.taskId] = (byTask[taskById[s.taskId] ?? s.taskId] ?? 0) + s.minutes;
  }

  const stats = [
    '# 统计报告',
    '',
    `> 生成时间：${now}　·　会话总数：${done.length}　·　总专注：${sum(done)} 分钟`,
    '',
    '## 今日',
    `- 日期：${today}`,
    `- 番茄：${todays.filter((s) => s.kind === 'pomodoro').length} 个`,
    `- 专注：${sum(todays)} 分钟`,
    `- 打断：${data.interruptions.filter((i) => i.date === today).length} 次`,
    '',
    '## 标签分布（分钟）',
    mdTable(['标签', '分钟'], Object.entries(byTag).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, String(v)])),
    '',
    '## 任务投入（分钟）',
    mdTable(['任务', '分钟'], Object.entries(byTask).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, String(v)])),
    '',
    '## 近 14 天',
    mdTable(
      ['日期', '番茄', '分钟'],
      done
        .reduce<{ date: string; pomo: number; min: number }[]>((acc, s) => {
          const row = acc.find((r) => r.date === s.date);
          if (row) {
            row.min += s.minutes;
            if (s.kind === 'pomodoro') row.pomo += 1;
          } else acc.push({ date: s.date, pomo: s.kind === 'pomodoro' ? 1 : 0, min: s.minutes });
          return acc;
        }, [])
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .slice(0, 14)
        .map((r) => [r.date, String(r.pomo), String(r.min)]),
    ),
    '',
  ].join('\n');

  // —— 任务清单 ——
  const taskRows = data.tasks.map((t) => [
    t.done ? '✅' : '⬜',
    t.title,
    t.priority,
    t.dueDate ?? '—',
    t.repeat === 'none' ? '—' : t.repeat,
    String(t.pomodoros),
    String(t.minutes),
    `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}`,
  ]);
  const subDetails = data.tasks
    .filter((t) => t.subtasks.length > 0)
    .map((t) => [`## ${t.title}`, '', ...t.subtasks.map((s) => `- [${s.done ? 'x' : ' '}] ${s.title}`), ''].join('\n'))
    .join('\n');

  const tasks = [
    '# 任务清单',
    '',
    `> 生成时间：${now}　·　任务总数：${data.tasks.length}（未完成 ${data.tasks.filter((t) => !t.done).length}）`,
    '',
    mdTable(['状态', '标题', '优先级', '截止', '重复', '🍅', '分钟', '子任务'], taskRows),
    '',
    subDetails ? `# 子任务明细\n\n${subDetails}` : '',
  ].join('\n');

  // —— 计时记录（近 500 条，全量见 JSON 源）——
  const recent = data.sessions.slice(-500).reverse();
  const sessions = [
    '# 计时记录',
    '',
    `> 生成时间：${now}　·　共 ${data.sessions.length} 条，以下为最近 ${recent.length} 条（全量见 JSON 源）`,
    '',
    mdTable(
      ['日期', '时间', '标签', '类型', '分钟', '状态', '任务'],
      recent.map((s) => [
        s.date,
        s.at ? s.at.slice(11, 19) : '',
        s.tag,
        s.kind === 'pomodoro' ? '番茄' : '正计时',
        String(s.minutes),
        s.outcome,
        s.taskId ? (taskById[s.taskId] ?? s.taskId) : '—',
      ]),
    ),
    '',
  ].join('\n');

  // —— 打断记录 ——
  const interrupts = [
    '# 打断记录',
    '',
    `> 生成时间：${now}　·　共 ${data.interruptions.length} 条（最多保留 500 条）`,
    '',
    mdTable(
      ['日期', '时间', '原因', '标签', '任务'],
      data.interruptions
        .slice(-200)
        .reverse()
        .map((i) => [i.date, i.at.slice(11, 19), i.reason, i.tag ?? '—', i.taskId ? (taskById[i.taskId] ?? i.taskId) : '—']),
    ),
    '',
  ].join('\n');

  // —— 导读（给 AI 的使用说明）——
  const readme = [
    '# 番茄时钟 · 数据报告（AI 可读）',
    '',
    `> 版本：v${app.getVersion()}　·　生成时间：${now}　·　由番茄时钟自动生成，每次数据变更后约 2 秒刷新`,
    '',
    '## 应用简介',
    '番茄时钟是桌面端专注工作法计时器（Electron + Vue + TypeScript），数据本地持久化。核心功能：',
    ...APP_FEATURES.map((f) => `- ${f}`),
    '',
    '## 这是什么',
    '本目录是番茄时钟**原始数据的 Markdown 投影**，为 AI/LLM 阅读优化（表格化、ISO 日期、中文语义标签）。',
    '**权威数据源**是 JSON（防丢、原子写），本目录为衍生视图，删除不影响数据。',
    '',
    '## 文件导航',
    '- `统计报告.md` — 今日/标签分布/任务投入/近 14 天',
    '- `任务清单.md` — 全部任务（状态/优先级/截止/重复/累计番茄）+ 子任务明细',
    '- `计时记录.md` — 会话明细（最近 500 条）',
    '- `打断记录.md` — 打断流水（最近 200 条）',
    '',
    '## 数据源位置',
    `- JSON 源：\`${app.getPath('userData')}\\data\\\`（settings / sessions / tasks / interruptions / window-state）`,
    `- 备份单文件：设置 → 数据备份 → 导出（含 \`$v\` 版本字段的完整 JSON）`,
    '',
    '## 字段语义',
    '- **番茄（kind=pomodoro）**：一段倒计时专注完成的记账，分钟数 = 配置的专注时长',
    '- **正计时（kind=countup）**：开放计时（跑步/带娃等）手动「完成」的一段，分钟数 = 实际经过（四舍五入）',
    '- **标签**：用户自定义分类（专注/跑步/带娃/剪辑视频/看书…）',
    '- **任务绑定**：会话的 taskId 非空时，时长同时累计到对应任务',
    '- **打断**：专注中途的干扰事件记录，不产生会话、不计时长',
    '- **重复任务**：daily/weekly/monthly，完成后到期日自动顺延',
    '',
  ].join('\n');

  return {
    'README.md': readme,
    '统计报告.md': stats,
    '任务清单.md': tasks,
    '计时记录.md': sessions,
    '打断记录.md': interrupts,
  };
}

export function renderReports(data: BackupData): string {
  const files = renderAll(data);
  const tryWrite = (dir: string): void => {
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(dir, name), content, 'utf-8');
    }
  };

  const dir = resolveReportDir();
  try {
    tryWrite(dir);
  } catch (err) {
    // 安装目录不可写（如未来装进 Program Files）→ 回退 userData
    const fallback = path.join(app.getPath('userData'), '数据报告');
    if (fallback === dir) throw err;
    logger.warn('报告目录不可写，回退到 userData', { dir, message: (err as Error).message });
    tryWrite(fallback);
    return fallback;
  }
  logger.info('MD 数据报告已生成', { dir, files: Object.keys(files).length });
  return dir;
}
