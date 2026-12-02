import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => import('./mocks/electron'));
vi.mock('../src/main/logger', () => ({
  logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {}, getLogPath: () => '' },
}));

beforeEach(() => {
  process.env.TEST_USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'pomodoro-report-'));
  vi.resetModules();
});

describe('MD 数据报告', () => {
  it('生成五个 AI 可读文档并含关键结构', async () => {
    const store = await import('../src/main/store');
    const { renderReports } = await import('../src/main/report');

    store.addTask({ title: '剪辑视频', priority: 'high' });
    const task = store.loadTasks()[0];
    store.recordSession({ tag: '剪辑视频', kind: 'pomodoro', minutes: 25, taskId: task.id });
    store.recordInterruption({ reason: '被叫走', tag: '剪辑视频' });

    const dir = renderReports(store.exportData());
    expect(dir).toContain('数据报告');

    for (const name of ['README.md', '统计报告.md', '任务清单.md', '计时记录.md', '打断记录.md']) {
      expect(fs.existsSync(path.join(dir, name))).toBe(true);
    }

    const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf-8');
    expect(readme).toContain('权威数据源'); // 告知 AI 源数据位置

    const stats = fs.readFileSync(path.join(dir, '统计报告.md'), 'utf-8');
    expect(stats).toContain('标签分布');
    expect(stats).toContain('剪辑视频');

    const tasks = fs.readFileSync(path.join(dir, '任务清单.md'), 'utf-8');
    expect(tasks).toContain('| 标题 |');
    expect(tasks).toContain('剪辑视频');
  });
});
