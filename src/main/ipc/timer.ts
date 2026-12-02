import { ipcMain } from 'electron';
import { logger } from '../logger';
import {
  getSnapshot, start, pause, toggle, reset, skip, setConfig, setTag, finishSession, setActiveTask,
} from '../timer';
import { applySystemSettings } from '../integrations';
import type { AppSettings, TimerState } from '../../shared/types';

const BOUNDS: Record<string, [number, number]> = {
  workMinutes: [1, 180],
  shortBreakMinutes: [1, 60],
  longBreakMinutes: [1, 120],
  longBreakEvery: [1, 8],
  goalPomodoros: [0, 24],
  soundVolume: [0, 100],
};

function validateConfig(cfg: unknown): Partial<AppSettings> {
  if (!cfg || typeof cfg !== 'object') throw new Error('非法参数');
  const input = cfg as Record<string, unknown>;
  const out: Partial<AppSettings> = {};
  for (const [key, [min, max]] of Object.entries(BOUNDS)) {
    if (input[key] === undefined) continue;
    const v = input[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
      throw new Error(`非法参数：${key} 须为 ${min}~${max} 之间的数字`);
    }
    (out as Record<string, number>)[key] = key === 'longBreakEvery' || key === 'goalPomodoros' ? Math.round(v) : v;
  }
  if (input.timerMode !== undefined) {
    if (input.timerMode !== 'countdown' && input.timerMode !== 'countup') throw new Error('非法参数：timerMode');
    out.timerMode = input.timerMode;
  }
  if (input.theme !== undefined) {
    if (input.theme !== 'light' && input.theme !== 'dark' && input.theme !== 'system') throw new Error('非法参数：theme');
    out.theme = input.theme;
  }
  if (input.soundTone !== undefined) {
    if (input.soundTone !== 'low' && input.soundTone !== 'mid' && input.soundTone !== 'high') throw new Error('非法参数：soundTone');
    out.soundTone = input.soundTone;
  }
  for (const key of ['autoStartNext', 'soundEnabled', 'globalHotkeyEnabled', 'openAtLogin'] as const) {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'boolean') throw new Error(`非法参数：${key}`);
      out[key] = input[key] as boolean;
    }
  }
  if (input.tags !== undefined) {
    const tags = input.tags;
    if (!Array.isArray(tags) || tags.length > 20 ||
        !tags.every((t) => typeof t === 'string' && t.length > 0 && t.length <= 20)) {
      throw new Error('非法参数：tags 须为最多 20 个短字符串');
    }
    out.tags = (tags as string[]).slice();
  }
  return out;
}

export function registerTimerIpc(): void {
  ipcMain.handle('timer:state', (): TimerState => getSnapshot());
  ipcMain.handle('timer:start', () => { start(); return getSnapshot(); });
  ipcMain.handle('timer:pause', () => { pause(); return getSnapshot(); });
  ipcMain.handle('timer:toggle', () => { toggle(); return getSnapshot(); });
  ipcMain.handle('timer:reset', () => { reset(); return getSnapshot(); });
  ipcMain.handle('timer:skip', () => { skip(); return getSnapshot(); });
  ipcMain.handle('timer:finishSession', () => { finishSession(); return getSnapshot(); });
  ipcMain.handle('timer:setTag', (_e, tag: unknown) => {
    if (typeof tag !== 'string') throw new Error('非法参数');
    setTag(tag);
    return getSnapshot();
  });
  ipcMain.handle('timer:setActiveTask', (_e, id: unknown) => {
    if (id != null && typeof id !== 'string') throw new Error('非法参数');
    setActiveTask(id as string | null);
    return getSnapshot();
  });
  ipcMain.handle('timer:setConfig', (_e, cfg: unknown) => {
    const clean = validateConfig(cfg);
    setConfig(clean);
    applySystemSettings(getSnapshot().config); // 快捷键/开机自启即时生效
    logger.info('设置已更新', clean);
    return getSnapshot();
  });
}
