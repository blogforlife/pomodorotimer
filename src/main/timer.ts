import { Notification } from 'electron';
import { logger } from './logger';
import { loadSettings, saveSettings, recordSession, getStatsSummary, getTask } from './store';
import type { AppSettings, Phase, TimerState, TimerMode } from '../shared/types';

// 计时引擎：主进程常驻。倒计时（番茄循环）/ 正计时（开放计时）、标签、任务绑定

const PHASE_META: Record<Phase, { label: string; done: string }> = {
  work: { label: '专注', done: '专注完成，休息一下吧' },
  shortBreak: { label: '短休', done: '休息结束，回到专注' },
  longBreak: { label: '长休', done: '长休结束，开始新一轮' },
};

let config: AppSettings = loadSettings();

const state = {
  phase: 'work' as Phase,
  mode: config.timerMode as TimerMode,
  tag: config.tags[0] ?? '专注',
  running: false,
  remainingMs: config.workMinutes * 60_000,
  elapsedMs: 0,
  workCountInSet: 0,
  completedPomodoros: getStatsSummary().today.completed,
  activeTaskId: null as string | null,
  activeTaskTitle: '',
};

let deadline = 0;
let startTs = 0;
let accumulated = 0;
let ticker: ReturnType<typeof setInterval> | null = null;
let lastEmitKey = '';
const listeners = new Set<(s: TimerState) => void>();

export function onTimerState(fn: (s: TimerState) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSnapshot(): TimerState {
  return {
    phase: state.phase,
    phaseLabel: PHASE_META[state.phase].label,
    mode: state.mode,
    tag: state.tag,
    running: state.running,
    remainingMs: Math.max(0, state.remainingMs),
    elapsedMs: state.elapsedMs,
    workCountInSet: state.workCountInSet,
    completedPomodoros: state.completedPomodoros,
    activeTaskId: state.activeTaskId,
    activeTaskTitle: state.activeTaskTitle,
    config: { ...config },
  };
}

export function formatRemaining(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function emit(force = false): void {
  const s = getSnapshot();
  const key = `${s.phase}:${s.mode}:${s.running}:${Math.ceil(s.remainingMs / 1000)}:${Math.ceil(s.elapsedMs / 1000)}`;
  if (!force && key === lastEmitKey) return;
  lastEmitKey = key;
  for (const fn of listeners) fn(s);
}

function phaseDurationMs(phase: Phase = state.phase): number {
  const mins = { work: config.workMinutes, shortBreak: config.shortBreakMinutes, longBreak: config.longBreakMinutes }[phase];
  return mins * 60_000;
}

function ensureTicker(): void {
  if (ticker) return;
  ticker = setInterval(() => {
    if (!state.running) return;
    if (state.mode === 'countup') {
      state.elapsedMs = accumulated + (Date.now() - startTs);
    } else {
      state.remainingMs = deadline - Date.now();
      if (state.remainingMs <= 0) {
        finishPhase(false);
        return;
      }
    }
    emit();
  }, 250);
}

function startRunning(): void {
  state.running = true;
  if (state.mode === 'countup') startTs = Date.now();
  else deadline = Date.now() + state.remainingMs;
  ensureTicker();
}

export function start(): void {
  if (state.running) return;
  startRunning();
  logger.info('计时开始', { mode: state.mode, phase: state.phase, tag: state.tag });
  emit(true);
}

export function pause(): void {
  if (!state.running) return;
  if (state.mode === 'countup') {
    accumulated += Date.now() - startTs;
    state.elapsedMs = accumulated;
  } else {
    state.remainingMs = Math.max(0, deadline - Date.now());
  }
  state.running = false;
  logger.info('计时暂停');
  emit(true);
}

export function toggle(): void {
  state.running ? pause() : start();
}

export function reset(): void {
  state.running = false;
  state.phase = 'work';
  state.mode = config.timerMode;
  state.workCountInSet = 0;
  state.remainingMs = phaseDurationMs('work');
  state.elapsedMs = 0;
  accumulated = 0;
  logger.info('计时重置');
  emit(true);
}

export function skip(): void {
  if (state.mode === 'countup') finishSession();
  else finishPhase(true);
}

export function finishSession(): void {
  const minutes = Math.max(1, Math.round(state.elapsedMs / 60_000));
  recordSession({ tag: state.tag, kind: 'countup', minutes, taskId: state.activeTaskId });
  logger.info('记录正计时会话', { tag: state.tag, minutes });
  new Notification({ title: '已记录', body: `${state.tag} · ${minutes} 分钟` }).show();
  state.running = false;
  state.elapsedMs = 0;
  accumulated = 0;
  emit(true);
}

export function setTag(tag: string): void {
  if (typeof tag !== 'string' || tag.length === 0 || tag.length > 20) return;
  state.tag = tag;
  logger.info('切换标签', { tag });
  emit(true);
}

export function setActiveTask(id: string | null): void {
  if (id == null || id === '') {
    state.activeTaskId = null;
    state.activeTaskTitle = '';
  } else {
    const t = getTask(id);
    if (!t) return;
    state.activeTaskId = t.id;
    state.activeTaskTitle = t.title;
    logger.info('绑定任务', { title: t.title });
  }
  emit(true);
}

function finishPhase(skipped: boolean): void {
  const finished = state.phase;
  state.running = false;

  if (finished === 'work') {
    if (!skipped) {
      state.workCountInSet = Math.min(state.workCountInSet + 1, config.longBreakEvery);
      recordSession({ tag: state.tag, kind: 'pomodoro', minutes: config.workMinutes, taskId: state.activeTaskId });
      state.completedPomodoros = getStatsSummary().today.completed;
      logger.info('完成一个番茄', { tag: state.tag, inSet: state.workCountInSet });
    }
    state.phase = state.workCountInSet >= config.longBreakEvery ? 'longBreak' : 'shortBreak';
  } else {
    if (finished === 'longBreak') state.workCountInSet = 0;
    state.phase = 'work';
  }

  state.remainingMs = phaseDurationMs();

  if (!skipped) {
    new Notification({
      title: `${PHASE_META[finished].label}结束`,
      body: `${PHASE_META[finished].done} · 下一阶段：${PHASE_META[state.phase].label}`,
    }).show();
    logger.info('进入下一阶段', { phase: state.phase, auto: config.autoStartNext });
    if (config.autoStartNext) startRunning();
    else emit(true);
  } else {
    logger.info('跳过当前阶段', { from: finished, to: state.phase });
    emit(true);
  }
}

export function setConfig(next: Partial<AppSettings>): void {
  config = { ...config, ...next };
  saveSettings(config);
  if (!state.running) {
    state.mode = config.timerMode;
    state.remainingMs = phaseDurationMs();
  }
  if (state.workCountInSet > config.longBreakEvery) state.workCountInSet = config.longBreakEvery;
  emit(true);
}
