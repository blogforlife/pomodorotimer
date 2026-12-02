import { app, ipcMain, BrowserWindow } from 'electron';
import { openSettings, openStats, openTasks, toggleMiniWindow } from '../window';
import type { VersionInfo } from '../../shared/types';

export function registerAppIpc(): void {
  ipcMain.handle('app:version', (): VersionInfo => ({
    app: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  }));

  ipcMain.handle('app:quit', () => {
    app.quit();
  });

  ipcMain.handle('window:control', (event, action: unknown): boolean => {
    if (action === 'settings') { openSettings(); return true; }
    if (action === 'stats') { openStats(); return true; }
    if (action === 'tasks') { openTasks(); return true; }
    if (action === 'mini') { toggleMiniWindow(); return true; }
    const win = BrowserWindow.fromWebContents(event.sender);
    if (action === 'minimize') win?.minimize();
    else if (action === 'hide') win?.hide();
    else if (action === 'close') win?.close();
    else throw new Error('非法参数');
    return true;
  });
}
