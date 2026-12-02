import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { AppSettings, Priority, Repeat, TimerState, StatsSummary, Task, VersionInfo, ImportResult } from '../shared/types';

console.log('[桥] preload 已就绪');

// 只暴露具名能力函数（通道白名单）；类型形状见 shared/types.ts 的 WindowApi
contextBridge.exposeInMainWorld('api', {
  // 应用
  getVersion: (): Promise<VersionInfo> => ipcRenderer.invoke('app:version'),
  quitApp: (): Promise<void> => ipcRenderer.invoke('app:quit'),
  controlWindow: (action: string): Promise<boolean> => ipcRenderer.invoke('window:control', action),

  // 计时
  getState: (): Promise<TimerState> => ipcRenderer.invoke('timer:state'),
  start: (): Promise<TimerState> => ipcRenderer.invoke('timer:start'),
  pause: (): Promise<TimerState> => ipcRenderer.invoke('timer:pause'),
  toggle: (): Promise<TimerState> => ipcRenderer.invoke('timer:toggle'),
  reset: (): Promise<TimerState> => ipcRenderer.invoke('timer:reset'),
  skip: (): Promise<TimerState> => ipcRenderer.invoke('timer:skip'),
  finishSession: (): Promise<TimerState> => ipcRenderer.invoke('timer:finishSession'),
  setTag: (tag: string): Promise<TimerState> => ipcRenderer.invoke('timer:setTag', tag),
  setActiveTask: (id: string | null): Promise<TimerState> => ipcRenderer.invoke('timer:setActiveTask', id),
  setConfig: (cfg: Partial<AppSettings>): Promise<TimerState> => ipcRenderer.invoke('timer:setConfig', cfg),

  // 任务
  listTasks: (): Promise<Task[]> => ipcRenderer.invoke('tasks:list'),
  addTask: (input: { title: string; priority?: Priority; dueDate?: string | null; repeat?: Repeat }): Promise<Task> =>
    ipcRenderer.invoke('tasks:add', input),
  updateTask: (id: string, patch: Record<string, unknown>): Promise<Task> => ipcRenderer.invoke('tasks:update', id, patch),
  deleteTask: (id: string): Promise<boolean> => ipcRenderer.invoke('tasks:delete', id),
  toggleTaskDone: (id: string): Promise<Task> => ipcRenderer.invoke('tasks:toggleDone', id),
  addSubtask: (taskId: string, title: string): Promise<Task> => ipcRenderer.invoke('tasks:addSubtask', taskId, title),
  toggleSubtask: (taskId: string, subId: string): Promise<Task> => ipcRenderer.invoke('tasks:toggleSubtask', taskId, subId),

  // 统计
  getStats: (): Promise<StatsSummary> => ipcRenderer.invoke('stats:get'),
  recordInterruption: (reason: string, tag?: string | null, taskId?: string | null): Promise<boolean> =>
    ipcRenderer.invoke('stats:recordInterruption', reason, tag, taskId),
  exportStatsCsv: (): Promise<string | null> => ipcRenderer.invoke('stats:exportCsv'),

  // 数据备份
  exportData: (): Promise<string | null> => ipcRenderer.invoke('data:export'),
  importData: (): Promise<ImportResult | null> => ipcRenderer.invoke('data:import'),
  generateReport: (): Promise<string> => ipcRenderer.invoke('report:generate'),

  // 拖放检查（真实路径不出桥）
  inspectFile: (file: File): Promise<{ name: string; size: number; lines: number | null; preview: string }> =>
    ipcRenderer.invoke('file:inspect', webUtils.getPathForFile(file)),

  // 状态推送
  onTick: (callback: (state: TimerState) => void): void => {
    ipcRenderer.on('timer:tick', (_event, state: TimerState) => callback(state));
  },
});
