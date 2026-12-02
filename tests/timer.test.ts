import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => import('./mocks/electron'));
vi.mock('../src/main/logger', () => ({
  logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {}, getLogPath: () => '' },
}));

import type { TimerState } from '../src/shared/types';

async function freshEngine() {
  vi.resetModules();
  const timer = await import('../src/main/timer');
  const store = await import('../src/main/store');
  return { timer, store };
}

beforeEach(() => {
  process.env.TEST_USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'pomodoro-timer-'));
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('倒计时番茄循环', () => {
  it('专注结束 → 记会话 → 进短休并自动开跑', async () => {
    const { timer, store } = await freshEngine();
    timer.setConfig({ workMinutes: 1, shortBreakMinutes: 1, longBreakEvery: 2, autoStartNext: true });

    const states: TimerState[] = [];
    timer.onTimerState((s) => states.push(s));
    timer.start();
    vi.advanceTimersByTime(61_000);

    const snap = timer.getSnapshot();
    expect(snap.phase).toBe('shortBreak');
    expect(snap.running).toBe(true); // 自动连续
    const sessions = store.loadSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].kind).toBe('pomodoro');
    expect(sessions[0].minutes).toBe(1);
  });

  it('满 2 个番茄（longBreakEvery=2）后进长休', async () => {
    const { timer } = await freshEngine();
    timer.setConfig({ workMinutes: 1, shortBreakMinutes: 1, longBreakEvery: 2, autoStartNext: true });
    timer.start();
    vi.advanceTimersByTime(61_000); // work1 → shortBreak
    vi.advanceTimersByTime(61_000); // shortBreak → work
    vi.advanceTimersByTime(61_000); // work2 → longBreak
    expect(timer.getSnapshot().phase).toBe('longBreak');
  });

  it('autoStartNext=false 时阶段结束停在暂停态', async () => {
    const { timer } = await freshEngine();
    timer.setConfig({ workMinutes: 1, autoStartNext: false });
    timer.start();
    vi.advanceTimersByTime(61_000);
    const snap = timer.getSnapshot();
    expect(snap.phase).toBe('shortBreak');
    expect(snap.running).toBe(false);
  });

  it('跳过专注段：不记会话，直接进休息', async () => {
    const { timer, store } = await freshEngine();
    timer.setConfig({ workMinutes: 1 });
    timer.start();
    timer.skip();
    expect(timer.getSnapshot().phase).toBe('shortBreak');
    expect(store.loadSessions()).toHaveLength(0);
  });
});

describe('正计时', () => {
  it('完成会话记录分钟数并清零', async () => {
    const { timer, store } = await freshEngine();
    timer.setConfig({ timerMode: 'countup' });
    timer.reset();
    timer.start();
    vi.advanceTimersByTime(90_000); // 1.5 分钟
    timer.skip(); // countup 的 skip = finishSession
    const sessions = store.loadSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].kind).toBe('countup');
    expect(sessions[0].minutes).toBe(2); // 四舍五入
    expect(timer.getSnapshot().elapsedMs).toBe(0);
    expect(timer.getSnapshot().running).toBe(false);
  });
});

describe('任务绑定与重置', () => {
  it('绑定任务的番茄累计到任务', async () => {
    const { timer, store } = await freshEngine();
    const task = store.addTask({ title: '写周报' });
    timer.setConfig({ workMinutes: 1, autoStartNext: false });
    timer.setActiveTask(task.id);
    expect(timer.getSnapshot().activeTaskTitle).toBe('写周报');
    timer.start();
    vi.advanceTimersByTime(61_000);
    expect(store.getTask(task.id)!.pomodoros).toBe(1);
  });

  it('reset 回到工作段起始态并清任务外的累计', async () => {
    const { timer } = await freshEngine();
    timer.setConfig({ workMinutes: 1, timerMode: 'countup' });
    timer.reset();
    timer.start();
    vi.advanceTimersByTime(30_000);
    timer.reset();
    const snap = timer.getSnapshot();
    expect(snap.phase).toBe('work');
    expect(snap.elapsedMs).toBe(0);
    expect(snap.running).toBe(false);
    expect(snap.mode).toBe('countup');
  });

  it('formatRemaining 格式正确', async () => {
    const { timer } = await freshEngine();
    expect(timer.formatRemaining(0)).toBe('00:00');
    expect(timer.formatRemaining(65_000)).toBe('01:05');
    expect(timer.formatRemaining(25 * 60_000)).toBe('25:00');
  });
});
