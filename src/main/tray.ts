import { app, Tray, Menu } from 'electron';
import path from 'node:path';
import { getMainWindow, toggleMiniWindow } from './window';
import { toggle, reset, skip, formatRemaining } from './timer';
import type { TimerState } from '../shared/types';

// tray 引用必须留在模块作用域（GC 坑）
let tray: Tray | null = null;
let lastTooltip = '';

function showMainWindow(): void {
  const win = getMainWindow();
  if (win) {
    win.show();
    win.focus();
  }
}

export function updateTray(s: TimerState): void {
  if (!tray) return;
  const tooltip = `番茄时钟 · ${s.phaseLabel} ${formatRemaining(s.mode === 'countup' ? s.elapsedMs : s.remainingMs)}`;
  if (tooltip !== lastTooltip) {
    tray.setToolTip(tooltip);
    lastTooltip = tooltip;
  }
}

export function setupTray(): void {
  const iconPath = path.join(app.getAppPath(), 'resources', 'icon.ico');
  tray = new Tray(iconPath);
  tray.setToolTip('番茄时钟');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '显示主窗口', click: showMainWindow },
      { type: 'separator' },
      { label: '开始 / 暂停', click: () => toggle() },
      { label: '跳过当前阶段', click: () => skip() },
      { label: '重置', click: () => reset() },
      { type: 'separator' },
      { label: '迷你计时窗', click: () => toggleMiniWindow() },
      { type: 'separator' },
      { label: '退出', click: () => app.quit() },
    ]),
  );
  tray.on('double-click', showMainWindow);
}
