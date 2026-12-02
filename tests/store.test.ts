import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => import('./mocks/electron'));
vi.mock('../src/main/logger', () => ({
  logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {}, getLogPath: () => '' },
}));

function freshDir(): void {
  process.env.TEST_USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'pomodoro-store-'));
}

function dataFile(name: string): string {
  return path.join(process.env.TEST_USER_DATA ?? '', 'data', name);
}

async function freshStore() {
  vi.resetModules();
  return import('../src/main/store');
}

beforeEach(freshDir);

describe('store 持久化纪律', () => {
  it('首次运行：无文件时用默认设置，不报错', async () => {
    const store = await freshStore();
    const s = store.loadSettings();
    expect(s.workMinutes).toBe(25);
    expect(s.timerMode).toBe('countdown');
  });

  it('原子写：保存后文件为合法 JSON，不留 .tmp', async () => {
    const store = await freshStore();
    store.saveSettings({ ...store.loadSettings(), workMinutes: 40 });
    expect(fs.existsSync(dataFile('settings.json'))).toBe(true);
    expect(fs.existsSync(dataFile('settings.json.tmp'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(dataFile('settings.json'), 'utf-8')).workMinutes).toBe(40);
  });

  it('坏文件降级：改名 .corrupted 并回退默认值', async () => {
    const store = await freshStore();
    store.saveSettings({ ...store.loadSettings(), workMinutes: 40 });
    fs.writeFileSync(dataFile('settings.json'), '{ 这不是 JSON', 'utf-8');
    const s = store.loadSettings();
    expect(s.workMinutes).toBe(25); // 默认值
    expect(fs.existsSync(dataFile('settings.json.corrupted'))).toBe(true);
  });

  it('旧 stats.json 一次性迁移为 sessions', async () => {
    const store = await freshStore();
    fs.mkdirSync(dataFile(''), { recursive: true });
    fs.writeFileSync(dataFile('stats.json'), JSON.stringify({ date: '2026-01-01', completed: 3 }), 'utf-8');
    const sessions = store.loadSessions();
    expect(sessions).toHaveLength(3);
    expect(sessions[0].kind).toBe('pomodoro');
    expect(fs.existsSync(dataFile('sessions.json'))).toBe(true); // 迁移落盘
  });
});

describe('任务累计', () => {
  it('带 taskId 的会话自动累计 🍅 与分钟', async () => {
    const store = await freshStore();
    const task = store.addTask({ title: '剪辑视频' });
    store.recordSession({ tag: '专注', kind: 'pomodoro', minutes: 25, taskId: task.id });
    store.recordSession({ tag: '专注', kind: 'countup', minutes: 10, taskId: task.id });
    const t = store.getTask(task.id)!;
    expect(t.pomodoros).toBe(1);
    expect(t.minutes).toBe(35);
  });

  it('重复任务完成即顺延到期日且保持未完成', async () => {
    const store = await freshStore();
    const task = store.addTask({ title: '每日跑步', repeat: 'daily', dueDate: '2026-01-01' });
    const done = store.toggleTaskDone(task.id)!;
    expect(done.done).toBe(false);
    expect(done.dueDate).toBe('2026-01-02');
  });
});

describe('备份校验', () => {
  it('拒绝错误版本与残缺结构', async () => {
    const store = await freshStore();
    expect(() => store.importData({ $v: 99 })).toThrow(/备份版本/);
    expect(() => store.importData({ $v: 1 })).toThrow(/数据数组/);
  });

  it('导入整体覆盖并返回条数', async () => {
    const store = await freshStore();
    store.addTask({ title: '旧任务' });
    const backup = store.exportData();
    store.deleteTask(backup.tasks[0].id);
    store.addTask({ title: '新任务' });
    const result = store.importData(backup);
    expect(result.tasks).toBe(1);
    expect(store.loadTasks()[0].title).toBe('旧任务');
  });
});

describe('窗口位置', () => {
  it('保存与读取往返', async () => {
    const store = await freshStore();
    store.saveWindowPos('main', 100.6, 200.4);
    expect(store.loadWindowState().main).toEqual({ x: 101, y: 200 });
  });
});
