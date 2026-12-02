import { ipcMain, dialog } from 'electron';
import fs from 'node:fs';
import { logger } from '../logger';
import { exportData, importData } from '../store';
import { setConfig } from '../timer';
import { renderReports } from '../report';
import { getMainWindow } from '../window';
import type { ImportResult } from '../../shared/types';

const MAX_IMPORT_SIZE = 50 * 1024 * 1024; // 50MB

// 业务域：数据备份（导出/导入）。对话框在主进程弹，路径不经页面。
export function registerDataIpc(): void {
  ipcMain.handle('data:export', async (): Promise<string | null> => {
    const win = getMainWindow();
    const opts = {
      defaultPath: `番茄时钟备份-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: '备份文件', extensions: ['json'] }],
    };
    const { canceled, filePath } = win
      ? await dialog.showSaveDialog(win, opts)
      : await dialog.showSaveDialog(opts);
    if (canceled || !filePath) return null;

    const data = exportData();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    logger.info('数据已导出', { filePath });
    return filePath;
  });

  ipcMain.handle('data:import', async (): Promise<ImportResult | null> => {
    const win = getMainWindow();
    const opts = {
      filters: [{ name: '备份文件', extensions: ['json'] }],
      properties: ['openFile' as const],
    };
    const { canceled, filePaths } = win
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts);
    if (canceled || filePaths.length === 0) return null;

    const file = filePaths[0];
    const stat = await fs.promises.stat(file);
    if (stat.size > MAX_IMPORT_SIZE) throw new Error('备份文件过大');

    const raw: unknown = JSON.parse(await fs.promises.readFile(file, 'utf-8'));
    const preview = raw as { sessions?: unknown[]; tasks?: unknown[]; interruptions?: unknown[] };

    const confirmOpts = {
      type: 'warning' as const,
      buttons: ['导入并覆盖', '取消'],
      defaultId: 1,
      title: '导入备份',
      message: '导入将覆盖当前全部数据，且不可撤销。',
      detail: `备份内容：${preview.sessions?.length ?? 0} 条计时 · ${preview.tasks?.length ?? 0} 个任务 · ${preview.interruptions?.length ?? 0} 条打断`,
    };
    const confirm = win
      ? await dialog.showMessageBox(win, confirmOpts)
      : await dialog.showMessageBox(confirmOpts);
    if (confirm.response !== 0) return null;

    const result = importData(raw);
    setConfig({}); // 触发计时配置重载并广播（导入的 settings 生效）
    return result;
  });

  ipcMain.handle('report:generate', (): string => {
    const dir = renderReports(exportData());
    logger.info('手动生成 MD 报告', { dir });
    return dir;
  });
}
