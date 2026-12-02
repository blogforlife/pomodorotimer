import { app, BrowserWindow, shell, screen } from 'electron';
import path from 'node:path';
import { logger } from './logger';
import { toggle } from './timer';
import { loadWindowState, saveWindowPos } from './store';

// 窗口工厂：无边框固定主窗 + 设置/统计/任务模态弹窗 + 迷你悬浮窗
declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;
let miniWindow: BrowserWindow | null = null;
let isQuitting = false;

export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

export function setQuitting(value: boolean): void {
  isQuitting = value;
}

function hardenWebContents(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) {
      logger.info('外链交系统浏览器', { url });
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const isDevServer = MAIN_WINDOW_VITE_DEV_SERVER_URL && url.startsWith(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    const isLocalFile = url.startsWith('file://');
    if (!isDevServer && !isLocalFile) {
      logger.warn('拦截页面内导航', { url });
      event.preventDefault();
    }
  });

  // 所有窗口统一健康监控（弹窗/迷你窗的页面错误必须进日志——曾是排错盲区）
  const pageLevel: Record<string, 'info' | 'warn' | 'error' | 'debug'> = { info: 'info', warning: 'warn', error: 'error', debug: 'debug' };
  win.webContents.on('console-message', (details) => {
    logger[pageLevel[details.level] ?? 'info'](`[页面] ${details.message}`, {
      source: details.sourceId, line: details.lineNumber,
    });
  });
  win.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    logger.error('页面加载失败', { errorCode, errorDescription, url: validatedURL });
  });
}

function loadPage(win: BrowserWindow, page: string): void {
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    void win.loadURL(`${MAIN_WINDOW_VITE_DEV_SERVER_URL}/${page}`);
  } else {
    void win.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/${page}`));
  }
}

// 恢复窗口位置；越界（换显示器/分辨率变化）时钳制回可见工作区
function restorePos(which: 'main' | 'mini', width: number, height: number): { x?: number; y?: number } {
  const saved = loadWindowState()[which];
  if (!saved) return {};
  const area = screen.getDisplayNearestPoint(saved).workArea;
  const x = Math.min(Math.max(saved.x, area.x), area.x + area.width - width);
  const y = Math.min(Math.max(saved.y, area.y), area.y + area.height - height);
  return { x, y };
}

function trackPos(win: BrowserWindow, which: 'main' | 'mini'): void {
  win.on('moved', () => {
    if (!win.isDestroyed()) {
      const [x, y] = win.getPosition();
      saveWindowPos(which, x, y);
    }
  });
}

export function createWindow(): BrowserWindow {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 520,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    frame: false,
    show: false,
    ...restorePos('main', 400, 520),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  loadPage(mainWindow, 'index.html');
  hardenWebContents(mainWindow);
  trackPos(mainWindow, 'main');

  mainWindow.once('ready-to-show', () => {
    logger.info('窗口就绪并显示');
    mainWindow?.show();
  });

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    logger.info('窗口关闭请求 → 隐藏到后台');
    event.preventDefault();
    mainWindow?.hide();
  });

  // 无菜单，快捷键在此接管（应用内生效）
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta)) return;
    const k = input.key.toLowerCase();
    if (k === 'q') {
      logger.info('Ctrl+Q → 退出');
      app.quit();
      event.preventDefault();
    } else if (k === 't') {
      toggle();
      event.preventDefault();
    } else if (k === 'm') {
      toggleMiniWindow();
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('did-finish-load', () => logger.info('页面加载完成'));
  if (!app.isPackaged) mainWindow.webContents.openDevTools();

  return mainWindow;
}

interface PanelHolder {
  win: BrowserWindow | null;
}

function openPanel(holder: PanelHolder, page: string, width: number, height: number, label: string): BrowserWindow {
  if (holder.win && !holder.win.isDestroyed()) {
    holder.win.show();
    holder.win.focus();
    return holder.win;
  }
  const win = new BrowserWindow({
    width,
    height,
    resizable: false,
    maximizable: false,
    frame: false,
    modal: true,
    parent: mainWindow ?? undefined,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
  });
  loadPage(win, page);
  hardenWebContents(win);
  win.once('ready-to-show', () => {
    logger.info(`${label}弹窗已打开`);
    win.show();
  });
  win.on('closed', () => {
    holder.win = null;
  });
  holder.win = win;
  return win;
}

const settingsHolder: PanelHolder = { win: null };
const statsHolder: PanelHolder = { win: null };
const tasksHolder: PanelHolder = { win: null };

export function openSettings(): void {
  openPanel(settingsHolder, 'settings.html', 420, 580, '设置');
}

export function openStats(): void {
  openPanel(statsHolder, 'stats.html', 440, 640, '统计');
}

export function openTasks(): void {
  openPanel(tasksHolder, 'tasks.html', 480, 660, '任务');
}

export function toggleMiniWindow(): void {
  if (miniWindow && !miniWindow.isDestroyed()) {
    if (miniWindow.isVisible()) miniWindow.hide();
    else {
      miniWindow.show();
      miniWindow.focus();
    }
    return;
  }
  miniWindow = new BrowserWindow({
    width: 240,
    height: 68,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    ...restorePos('mini', 240, 68),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
  });
  loadPage(miniWindow, 'mini.html');
  hardenWebContents(miniWindow);
  trackPos(miniWindow, 'mini');
  miniWindow.once('ready-to-show', () => {
    logger.info('迷你计时窗已创建');
    miniWindow?.show();
  });
  miniWindow.on('closed', () => {
    miniWindow = null;
  });
}
