import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import { logger } from './logger';
import { renderReports } from './report';
import type {
  AppSettings, Task, SubTask, Priority, Repeat, SessionRecord, Interruption, StatsSummary, StatBlock,
  BackupData, ImportResult, WindowState,
} from '../shared/types';

// 数据持久化：settings.json / sessions.json / tasks.json / interruptions.json（原子写）

const DEFAULT_SETTINGS: AppSettings = {
  workMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  timerMode: 'countdown',
  autoStartNext: true,
  soundEnabled: true,
  goalPomodoros: 8,
  tags: ['专注', '跑步', '带娃', '剪辑视频', '看书'],
  theme: 'system',
  globalHotkeyEnabled: false,
  openAtLogin: false,
  soundVolume: 30,
  soundTone: 'mid',
};

const dataDir = (): string => path.join(app.getPath('userData'), 'data');
const settingsFile = (): string => path.join(dataDir(), 'settings.json');
const sessionsFile = (): string => path.join(dataDir(), 'sessions.json');
const tasksFile = (): string => path.join(dataDir(), 'tasks.json');
const interruptionsFile = (): string => path.join(dataDir(), 'interruptions.json');
const legacyStatsFile = (): string => path.join(dataDir(), 'stats.json');

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      try {
        fs.renameSync(file, `${file}.corrupted`);
        logger.warn('数据文件损坏，已留档', { file });
      } catch { /* 用默认值 */ }
    }
    return fallback;
  }
}

function writeJson(file: string, value: unknown): void {
  try {
    fs.mkdirSync(dataDir(), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf-8');
    fs.renameSync(tmp, file);
    scheduleReportRefresh(); // 数据变更 → 去抖刷新 MD 投影（AI 可读报告）
  } catch (err) {
    logger.error('写数据文件失败', { file, message: (err as Error).message });
  }
}

// MD 报告去抖：任意数据写入后 2 秒生成一次（渲染很快，无需逐条）
let reportTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleReportRefresh(): void {
  if (reportTimer) clearTimeout(reportTimer);
  reportTimer = setTimeout(() => {
    reportTimer = null;
    refreshReportsNow();
  }, 2000);
}

export function refreshReportsNow(): void {
  try {
    renderReports(exportData());
  } catch (err) {
    logger.warn('MD 报告生成失败', { message: (err as Error).message });
  }
}

function today(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function ymd(d: Date): string {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(settingsFile(), {}) };
}

export function saveSettings(settings: AppSettings): void {
  writeJson(settingsFile(), settings);
}

// ===== 会话 =====
export function loadSessions(): SessionRecord[] {
  const s = readJson<SessionRecord[] | null>(sessionsFile(), null);
  if (Array.isArray(s)) return s;
  const legacy = readJson<{ days?: { date: string; completed?: number }[]; date?: string; completed?: number } | null>(legacyStatsFile(), null);
  const days = legacy?.days ?? (legacy?.date ? [legacy as { date: string; completed?: number }] : []);
  const migrated: SessionRecord[] = days.flatMap((d) =>
    Array.from({ length: d.completed ?? 0 }, () => ({
      date: d.date, tag: '专注', kind: 'pomodoro' as const, minutes: 25, outcome: 'done', taskId: null, at: '',
    })),
  );
  writeJson(sessionsFile(), migrated);
  return migrated;
}

export function recordSession(input: {
  tag: string; kind: 'pomodoro' | 'countup'; minutes: number; outcome?: string; taskId?: string | null;
}): number {
  const sessions = loadSessions();
  sessions.push({
    date: today(), tag: input.tag, kind: input.kind, minutes: input.minutes,
    outcome: input.outcome ?? 'done', taskId: input.taskId ?? null, at: new Date().toISOString(),
  });
  writeJson(sessionsFile(), sessions);
  if ((input.outcome ?? 'done') === 'done' && input.taskId) {
    accumulateTask(input.taskId, input.minutes, input.kind === 'pomodoro' ? 1 : 0);
  }
  return sessions.length;
}

// ===== 任务 =====
export function loadTasks(): Task[] {
  return readJson<Task[]>(tasksFile(), []);
}

function saveTasks(list: Task[]): void {
  writeJson(tasksFile(), list);
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function advanceDate(date: string, repeat: Repeat): string {
  const d = new Date(`${date}T00:00:00`);
  if (repeat === 'daily') d.setDate(d.getDate() + 1);
  else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
  else if (repeat === 'monthly') d.setMonth(d.getMonth() + 1);
  return ymd(d);
}

export function addTask(input: { title: string; priority?: Priority; dueDate?: string | null; repeat?: Repeat }): Task {
  const tasks = loadTasks();
  const task: Task = {
    id: newId(),
    title: input.title,
    priority: input.priority ?? 'medium',
    dueDate: input.dueDate ?? null,
    repeat: input.repeat ?? 'none',
    subtasks: [],
    done: false,
    createdAt: new Date().toISOString(),
    pomodoros: 0,
    minutes: 0,
  };
  tasks.unshift(task);
  saveTasks(tasks);
  return task;
}

export function updateTask(id: string, patch: Partial<Pick<Task, 'title' | 'priority' | 'dueDate' | 'repeat'>>): Task {
  const tasks = loadTasks();
  const t = tasks.find((x) => x.id === id);
  if (!t) throw new Error('任务不存在');
  Object.assign(t, patch);
  saveTasks(tasks);
  return t;
}

export function deleteTask(id: string): void {
  saveTasks(loadTasks().filter((x) => x.id !== id));
}

export function toggleTaskDone(id: string): Task | undefined {
  const tasks = loadTasks();
  const t = tasks.find((x) => x.id === id);
  if (!t) return undefined;
  if (t.done) t.done = false;
  else if (t.repeat !== 'none') t.dueDate = advanceDate(t.dueDate ?? today(), t.repeat);
  else t.done = true;
  saveTasks(tasks);
  return t;
}

export function addSubtask(taskId: string, title: string): Task {
  const tasks = loadTasks();
  const t = tasks.find((x) => x.id === taskId);
  if (!t) throw new Error('任务不存在');
  const sub: SubTask = { id: newId(), title, done: false };
  t.subtasks.push(sub);
  saveTasks(tasks);
  return t;
}

export function toggleSubtask(taskId: string, subId: string): Task | undefined {
  const tasks = loadTasks();
  const t = tasks.find((x) => x.id === taskId);
  const s = t?.subtasks.find((x) => x.id === subId);
  if (s) s.done = !s.done;
  saveTasks(tasks);
  return t;
}

export function accumulateTask(id: string, minutes: number, pomodoros: number): void {
  const tasks = loadTasks();
  const t = tasks.find((x) => x.id === id);
  if (!t) return;
  t.minutes += minutes;
  t.pomodoros += pomodoros;
  saveTasks(tasks);
}

export function getTask(id: string): Task | null {
  return loadTasks().find((x) => x.id === id) ?? null;
}

// ===== 打断 =====
export function loadInterruptions(): Interruption[] {
  return readJson<Interruption[]>(interruptionsFile(), []);
}

export function recordInterruption(input: { reason: string; tag?: string | null; taskId?: string | null }): number {
  const list = loadInterruptions();
  list.push({
    date: today(), at: new Date().toISOString(),
    reason: input.reason, tag: input.tag ?? null, taskId: input.taskId ?? null,
  });
  writeJson(interruptionsFile(), list.slice(-500));
  return list.length;
}

// ===== 统计 =====
function aggregate(rows: SessionRecord[]): StatBlock {
  return {
    sessions: rows.length,
    completed: rows.filter((r) => r.kind === 'pomodoro').length,
    minutes: rows.reduce((a, r) => a + r.minutes, 0),
  };
}

export function getStatsSummary(): StatsSummary {
  const sessions = loadSessions();
  const done = sessions.filter((s) => s.outcome === 'done');
  const t = today();
  const todays = done.filter((s) => s.date === t);
  const todayRow = {
    completed: todays.filter((s) => s.kind === 'pomodoro').length,
    countupSessions: todays.filter((s) => s.kind === 'countup').length,
    focusMinutes: todays.reduce((a, s) => a + s.minutes, 0),
  };

  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const week = aggregate(done.filter((s) => s.date >= ymd(monday)));
  const month = aggregate(done.filter((s) => s.date.startsWith(t.slice(0, 7))));
  const year = aggregate(done.filter((s) => s.date.startsWith(t.slice(0, 4))));
  const totals = aggregate(done);

  const heat: StatsSummary['heat'] = [];
  for (let i = 104; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = ymd(d);
    heat.push({ date: key, minutes: done.filter((s) => s.date === key).reduce((a, s) => a + s.minutes, 0) });
  }

  const days: StatsSummary['days'] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = ymd(d);
    const rows = done.filter((s) => s.date === key);
    days.push({ date: key, completed: rows.filter((r) => r.kind === 'pomodoro').length, minutes: rows.reduce((a, r) => a + r.minutes, 0) });
  }

  const byTag: StatsSummary['byTag'] = {};
  const byTask: StatsSummary['byTask'] = {};
  const taskTitles = Object.fromEntries(loadTasks().map((x) => [x.id, x.title]));
  for (const s of done) {
    byTag[s.tag] ??= { minutes: 0, sessions: 0 };
    byTag[s.tag].minutes += s.minutes;
    byTag[s.tag].sessions += 1;
    if (s.taskId) {
      byTask[s.taskId] ??= { title: taskTitles[s.taskId] ?? '(已删除)', minutes: 0, pomodoros: 0 };
      byTask[s.taskId].minutes += s.minutes;
      byTask[s.taskId].pomodoros += s.kind === 'pomodoro' ? 1 : 0;
    }
  }

  const interruptions = loadInterruptions();
  return {
    today: todayRow,
    totals, week, month, year,
    days,
    heat,
    byTag,
    byTask,
    interruptions: {
      todayCount: interruptions.filter((i) => i.date === t).length,
      total: interruptions.length,
      recent: interruptions.slice(-15).reverse(),
    },
  };
}

// ===== 窗口位置记忆 =====
const windowStateFile = (): string => path.join(dataDir(), 'window-state.json');

export function loadWindowState(): WindowState {
  return readJson<WindowState>(windowStateFile(), {});
}

export function saveWindowPos(which: 'main' | 'mini', x: number, y: number): void {
  const s = loadWindowState();
  s[which] = { x: Math.round(x), y: Math.round(y) };
  writeJson(windowStateFile(), s);
}

// ===== 备份导出 / 导入 =====
export function exportData(): BackupData {
  return {
    $v: 1,
    exportedAt: new Date().toISOString(),
    settings: loadSettings(),
    sessions: loadSessions(),
    tasks: loadTasks(),
    interruptions: loadInterruptions(),
  };
}

function validateBackup(raw: unknown): BackupData {
  if (!raw || typeof raw !== 'object') throw new Error('备份文件格式错误');
  const b = raw as Record<string, unknown>;
  if (b.$v !== 1) throw new Error(`不支持的备份版本：${String(b.$v)}`);
  if (!Array.isArray(b.sessions) || !Array.isArray(b.tasks) || !Array.isArray(b.interruptions)) {
    throw new Error('备份文件缺少数据数组');
  }
  if (b.sessions.length > 200_000 || b.tasks.length > 10_000 || b.interruptions.length > 10_000) {
    throw new Error('备份文件数据量异常');
  }
  if (!b.settings || typeof b.settings !== 'object') throw new Error('备份文件缺少设置');
  const s = b.settings as Record<string, unknown>;
  for (const key of ['workMinutes', 'shortBreakMinutes', 'longBreakMinutes', 'longBreakEvery', 'goalPomodoros']) {
    if (typeof s[key] !== 'number' || !Number.isFinite(s[key])) throw new Error(`备份设置损坏：${key}`);
  }
  return b as unknown as BackupData;
}

export function importData(raw: unknown): ImportResult {
  const backup = validateBackup(raw);
  // 整体覆盖（备份恢复语义，调用方需先与用户确认）
  writeJson(settingsFile(), backup.settings);
  writeJson(sessionsFile(), backup.sessions);
  writeJson(tasksFile(), backup.tasks);
  writeJson(interruptionsFile(), backup.interruptions);
  logger.info('数据已从备份导入', {
    sessions: backup.sessions.length,
    tasks: backup.tasks.length,
    interruptions: backup.interruptions.length,
  });
  return {
    sessions: backup.sessions.length,
    tasks: backup.tasks.length,
    interruptions: backup.interruptions.length,
  };
}
