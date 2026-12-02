import { ipcMain, dialog } from 'electron';
import fs from 'node:fs';
import { logger } from '../logger';
import { getStatsSummary, recordInterruption, loadSessions } from '../store';
import { getMainWindow } from '../window';
import type { StatsSummary } from '../../shared/types';

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function registerStatsIpc(): void {
  ipcMain.handle('stats:get', (): StatsSummary => getStatsSummary());

  ipcMain.handle('stats:exportCsv', async (): Promise<string | null> => {
    const win = getMainWindow();
    const opts = {
      defaultPath: `番茄时钟统计-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV 表格', extensions: ['csv'] }],
    };
    const { canceled, filePath } = win
      ? await dialog.showSaveDialog(win, opts)
      : await dialog.showSaveDialog(opts);
    if (canceled || !filePath) return null;

    const rows = [['日期', '标签', '类型', '分钟', '状态', '任务ID', '时间'].join(',')];
    for (const s of loadSessions()) {
      rows.push([s.date, csvCell(s.tag), s.kind, String(s.minutes), s.outcome, s.taskId ?? '', s.at].join(','));
    }
    fs.writeFileSync(filePath, `\uFEFF${rows.join('\n')}`, 'utf-8'); // BOM 让 Excel 正确识别中文
    logger.info('统计已导出 CSV', { filePath });
    return filePath;
  });

  ipcMain.handle('stats:recordInterruption', (_e, reason: unknown, tag: unknown, taskId: unknown): boolean => {
    if (typeof reason !== 'string' || reason.trim().length === 0 || reason.length > 50) {
      throw new Error('非法参数：reason 须为 1~50 字符');
    }
    recordInterruption({
      reason: reason.trim(),
      tag: typeof tag === 'string' ? tag : null,
      taskId: typeof taskId === 'string' ? taskId : null,
    });
    logger.info('记录打断', { reason: reason.trim() });
    return true;
  });
}
