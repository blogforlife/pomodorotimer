// 主进程 / preload / 渲染层共享类型

export interface AppSettings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  timerMode: 'countdown' | 'countup';
  autoStartNext: boolean;
  soundEnabled: boolean;
  goalPomodoros: number;
  tags: string[];
  theme: 'light' | 'dark' | 'system';
  globalHotkeyEnabled: boolean; // Ctrl+Alt+T 全局唤回
  openAtLogin: boolean; // 开机自启
  soundVolume: number; // 0~100
  soundTone: 'low' | 'mid' | 'high';
}

// 窗口位置记忆（独立文件，不混进设置）
export interface WindowState {
  main?: { x: number; y: number } | null;
  mini?: { x: number; y: number } | null;
}

export type Phase = 'work' | 'shortBreak' | 'longBreak';
export type TimerMode = 'countdown' | 'countup';
export type Priority = 'high' | 'medium' | 'low';
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly';

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  priority: Priority;
  dueDate: string | null;
  repeat: Repeat;
  subtasks: SubTask[];
  done: boolean;
  createdAt: string;
  pomodoros: number;
  minutes: number;
}

export interface SessionRecord {
  date: string;
  tag: string;
  kind: 'pomodoro' | 'countup';
  minutes: number;
  outcome: string;
  taskId: string | null;
  at: string;
}

export interface Interruption {
  date: string;
  at: string;
  reason: string;
  tag: string | null;
  taskId: string | null;
}

export interface TimerState {
  phase: Phase;
  phaseLabel: string;
  mode: TimerMode;
  tag: string;
  running: boolean;
  remainingMs: number;
  elapsedMs: number;
  workCountInSet: number;
  completedPomodoros: number;
  activeTaskId: string | null;
  activeTaskTitle: string;
  config: AppSettings;
}

export interface StatBlock {
  sessions: number;
  completed: number;
  minutes: number;
}

export interface StatsSummary {
  today: { completed: number; countupSessions: number; focusMinutes: number };
  totals: { sessions: number; minutes: number };
  week: StatBlock;
  month: StatBlock;
  year: StatBlock;
  days: { date: string; completed: number; minutes: number }[];
  heat: { date: string; minutes: number }[];
  byTag: Record<string, { minutes: number; sessions: number }>;
  byTask: Record<string, { title: string; minutes: number; pomodoros: number }>;
  interruptions: { todayCount: number; total: number; recent: Interruption[] };
}

export interface VersionInfo {
  app: string;
  electron: string;
  chrome: string;
  node: string;
}

export const APP_FEATURES = [
  '经典番茄循环（25/5/15，可自定义）与 52/17、自由计时预设',
  '正计时/倒计时双模式，标签分类，阶段铃声+通知',
  '任务待办：优先级、子任务、重复任务、截止日期，▶ 绑定番茄自动累计',
  '每日目标进度条；统计：热力图、标签饼图、周/月/年报表、打断记录',
  'CSV 报表导出；数据备份/恢复；AI 可读 Markdown 报告',
  '深色模式、窗口位置记忆、托盘+迷你悬浮窗、全局快捷键、开机自启',
] as const;

// 备份文件格式（导出/导入）
export interface BackupData {
  $v: 1;
  exportedAt: string;
  settings: AppSettings;
  sessions: SessionRecord[];
  tasks: Task[];
  interruptions: Interruption[];
}

export interface ImportResult {
  sessions: number;
  tasks: number;
  interruptions: number;
}

// preload 暴露给页面的 API 形状
export interface WindowApi {
  getVersion: () => Promise<VersionInfo>;
  quitApp: () => Promise<void>;
  controlWindow: (action: string) => Promise<boolean>;
  getState: () => Promise<TimerState>;
  start: () => Promise<TimerState>;
  pause: () => Promise<TimerState>;
  toggle: () => Promise<TimerState>;
  reset: () => Promise<TimerState>;
  skip: () => Promise<TimerState>;
  finishSession: () => Promise<TimerState>;
  setTag: (tag: string) => Promise<TimerState>;
  setActiveTask: (id: string | null) => Promise<TimerState>;
  setConfig: (cfg: Partial<AppSettings>) => Promise<TimerState>;
  listTasks: () => Promise<Task[]>;
  addTask: (input: { title: string; priority?: Priority; dueDate?: string | null; repeat?: Repeat }) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Pick<Task, 'title' | 'priority' | 'dueDate' | 'repeat'>>) => Promise<Task>;
  deleteTask: (id: string) => Promise<boolean>;
  toggleTaskDone: (id: string) => Promise<Task | undefined>;
  addSubtask: (taskId: string, title: string) => Promise<Task>;
  toggleSubtask: (taskId: string, subId: string) => Promise<Task | undefined>;
  getStats: () => Promise<StatsSummary>;
  recordInterruption: (reason: string, tag?: string | null, taskId?: string | null) => Promise<boolean>;
  exportStatsCsv: () => Promise<string | null>;
  exportData: () => Promise<string | null>;
  importData: () => Promise<ImportResult | null>;
  generateReport: () => Promise<string>;
  inspectFile: (file: File) => Promise<{ name: string; size: number; lines: number | null; preview: string }>;
  onTick: (callback: (state: TimerState) => void) => void;
}

declare global {
  interface Window {
    api: WindowApi;
  }
}
