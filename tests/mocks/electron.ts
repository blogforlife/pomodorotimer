// electron 模块替身：userData 通过环境变量传入（跨 vi.resetModules 稳定），Notification 静默
export const app = {
  getPath: (): string => process.env.TEST_USER_DATA ?? '',
  getVersion: (): string => '0.0.0-test',
  isPackaged: false,
  quit: (): void => undefined,
  on: (): void => undefined,
  whenReady: (): Promise<void> => Promise.resolve(),
  requestSingleInstanceLock: (): boolean => true,
};

export class Notification {
  constructor(_options: unknown) {}
  show(): void {}
}

export const dialog = {
  showSaveDialog: async () => ({ canceled: true, filePath: undefined }),
  showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
  showMessageBox: async () => ({ response: 1 }),
};

export class BrowserWindow {
  static getAllWindows(): BrowserWindow[] { return []; }
  static fromWebContents(): null { return null; }
}

export class Tray {}
export class Menu {
  static setApplicationMenu(): void {}
  static buildFromTemplate(t: unknown): unknown { return t; }
}

export const shell = { openExternal: async (): Promise<void> => undefined };
export const screen = {
  getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
};
export const ipcMain = { handle: (): void => undefined };
export const webUtils = { getPathForFile: (): string => '' };
export const contextBridge = { exposeInMainWorld: (): void => undefined };
export const ipcRenderer = { invoke: async (): Promise<unknown> => undefined, on: (): void => undefined };
