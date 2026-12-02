import { app, globalShortcut } from 'electron';
import { logger } from './logger';
import { getMainWindow } from './window';
import type { AppSettings } from '../shared/types';

// 系统集成：全局快捷键 + 开机自启（随设置即时生效）
const HOTKEY = 'CommandOrControl+Alt+T';

function showMainWindow(): void {
  const win = getMainWindow();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
}

export function applySystemSettings(cfg: Pick<AppSettings, 'globalHotkeyEnabled' | 'openAtLogin'>): void {
  try {
    globalShortcut.unregister(HOTKEY);
    if (cfg.globalHotkeyEnabled) {
      const ok = globalShortcut.register(HOTKEY, showMainWindow);
      if (ok) logger.info('全局快捷键已注册', { hotkey: HOTKEY });
      else logger.warn('全局快捷键注册失败（可能被其他应用占用）', { hotkey: HOTKEY });
    }
    app.setLoginItemSettings({ openAtLogin: cfg.openAtLogin });
  } catch (err) {
    logger.error('系统集成设置失败', { message: (err as Error).message });
  }
}

export function cleanupSystemSettings(): void {
  globalShortcut.unregisterAll();
}
