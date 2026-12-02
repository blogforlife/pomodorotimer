import { app, BrowserWindow } from 'electron';
import started from 'electron-squirrel-startup';
import { logger } from './logger';
import { createWindow, getMainWindow, setQuitting } from './window';
import { registerAppIpc } from './ipc/app';
import { registerTimerIpc } from './ipc/timer';
import { registerStatsIpc } from './ipc/stats';
import { registerTasksIpc } from './ipc/tasks';
import { registerFileIpc } from './ipc/file';
import { registerDataIpc } from './ipc/data';
import { onTimerState, formatRemaining, getSnapshot } from './timer';
import { refreshReportsNow } from './store';
import { applySystemSettings, cleanupSystemSettings } from './integrations';
import { setupMenu } from './menu';
import { setupTray, updateTray } from './tray';

process.on('uncaughtException', (err) => {
  logger.error('未捕获异常', { message: err.message, stack: err.stack });
});
process.on('unhandledRejection', (reason) => {
  logger.error('未处理的 Promise 拒绝', { reason: String(reason) });
});

logger.info('应用启动', {
  platform: process.platform,
  electron: process.versions.electron,
  logPath: logger.getLogPath(),
});

registerAppIpc();
registerTimerIpc();
registerStatsIpc();
registerTasksIpc();
registerFileIpc();
registerDataIpc();

// 计时状态：广播所有窗口（模式 B）+ 标题 + 托盘
onTimerState((s) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('timer:tick', s);
  }
  const main = getMainWindow();
  if (main && !main.isDestroyed()) {
    const ms = s.mode === 'countup' ? s.elapsedMs : s.remainingMs;
    main.setTitle(`${formatRemaining(ms)} ${s.phaseLabel} - 番茄时钟`);
  }
  updateTray(s);
});

if (started) app.quit();

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  logger.warn('未获得单实例锁，退出（已有实例在运行）');
  app.quit();
} else {
  app.on('second-instance', () => {
    logger.info('收到 second-instance，唤回已有窗口');
    const win = getMainWindow();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.on('before-quit', () => {
    logger.info('应用退出');
    setQuitting(true);
  });

  app.on('will-quit', () => cleanupSystemSettings()); // 全局快捷键必须显式释放

  void app.whenReady().then(() => {
    logger.info('主进程就绪');
    createWindow();
    setupMenu();
    setupTray();
    applySystemSettings(getSnapshot().config); // 恢复全局快捷键/开机自启
    refreshReportsNow(); // 启动即生成 MD 数据报告（AI 可读）

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else getMainWindow()?.show();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
