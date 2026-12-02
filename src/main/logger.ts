import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

// 极简日志模块：显式 utf-8 落盘，写失败不能弄挂应用
type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const envLevel = (process.env.LOG_LEVEL ?? 'info').toLowerCase() as Level;
const MIN_LEVEL: number = LEVELS[envLevel] ?? LEVELS.info;

function logDir(): string {
  return path.join(app.getPath('userData'), 'logs');
}

function logFile(): string {
  const d = new Date();
  const ymd = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  return path.join(logDir(), `app-${ymd}.log`);
}

function fmtMeta(meta?: unknown): string {
  if (meta === undefined) return '';
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch {
    return ' [meta 不可序列化]';
  }
}

function write(level: Level, message: string, meta?: unknown): void {
  if (LEVELS[level] < MIN_LEVEL) return;
  const line = `${new Date().toISOString()} [${level.toUpperCase().padEnd(5)}] ${message}${fmtMeta(meta)}\n`;
  const out = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  out(line.trimEnd());
  try {
    fs.mkdirSync(logDir(), { recursive: true });
    fs.appendFileSync(logFile(), line, 'utf-8');
  } catch (err) {
    console.error(`[logger] 写日志失败: ${(err as Error).message}`);
  }
}

export const logger = {
  debug: (message: string, meta?: unknown) => write('debug', message, meta),
  info: (message: string, meta?: unknown) => write('info', message, meta),
  warn: (message: string, meta?: unknown) => write('warn', message, meta),
  error: (message: string, meta?: unknown) => write('error', message, meta),
  getLogPath: (): string => logFile(),
};
