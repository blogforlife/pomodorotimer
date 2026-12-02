import { ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { logger } from '../logger';

const ALLOWED = /\.(txt|md|json|log)$/i;
const MAX_FULL_READ = 2 * 1024 * 1024;

interface InspectResult {
  name: string;
  size: number;
  lines: number | null;
  preview: string;
}

export function registerFileIpc(): void {
  ipcMain.handle('file:inspect', async (_e, filePath: unknown): Promise<InspectResult> => {
    if (typeof filePath !== 'string' || filePath.length === 0) throw new Error('非法参数');
    if (!ALLOWED.test(filePath)) {
      logger.warn('file:inspect 拒绝了不支持的类型', { ext: path.extname(filePath) });
      throw new Error('不支持的文件类型（仅 txt / md / json / log）');
    }

    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) throw new Error('不是普通文件');

    const result: InspectResult = { name: path.basename(filePath), size: stat.size, lines: null, preview: '' };
    if (stat.size <= MAX_FULL_READ) {
      const text = await fs.promises.readFile(filePath, 'utf-8');
      result.lines = text.split('\n').length;
      result.preview = text.slice(0, 500);
    } else {
      result.preview = '（文件超过 2MB，仅显示基本信息）';
    }
    logger.info('检查拖入文件', { name: result.name, size: result.size });
    return result;
  });
}
