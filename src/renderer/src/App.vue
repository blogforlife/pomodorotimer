<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import type { TimerState, VersionInfo } from '../../shared/types';
import { applyTheme } from './theme';

const versions = ref<VersionInfo>({ app: '', electron: '', chrome: '', node: '' });

const state = ref<TimerState>({
  phase: 'work',
  phaseLabel: '专注',
  mode: 'countdown',
  tag: '专注',
  running: false,
  remainingMs: 25 * 60000,
  elapsedMs: 0,
  workCountInSet: 0,
  completedPomodoros: 0,
  activeTaskId: null,
  activeTaskTitle: '',
  config: {
    workMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 4,
    timerMode: 'countdown', autoStartNext: true, soundEnabled: true,
    goalPomodoros: 8, tags: ['专注'], theme: 'system',
    globalHotkeyEnabled: false, openAtLogin: false, soundVolume: 30, soundTone: 'mid',
  },
});

const PHASE_META: Record<string, { label: string; color: string }> = {
  work: { label: '专注', color: '#e74c3c' },
  shortBreak: { label: '短休', color: '#27ae60' },
  longBreak: { label: '长休', color: '#2980b9' },
};
const phaseMeta = computed(() => PHASE_META[state.value.phase] ?? PHASE_META.work);

const timeText = computed(() => {
  const ms = state.value.mode === 'countup' ? state.value.elapsedMs : state.value.remainingMs;
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
});

const progress = computed(() => {
  if (state.value.mode === 'countup') return 1;
  const minutes =
    state.value.phase === 'work' ? state.value.config.workMinutes
      : state.value.phase === 'shortBreak' ? state.value.config.shortBreakMinutes
        : state.value.config.longBreakMinutes;
  return Math.min(1, Math.max(0, 1 - state.value.remainingMs / (minutes * 60000)));
});

const CIRCUMFERENCE = 2 * Math.PI * 90;

const goalPercent = computed(() => {
  const g = state.value.config.goalPomodoros;
  return g > 0 ? Math.min(100, Math.round((state.value.completedPomodoros / g) * 100)) : 0;
});

async function toggleTimer(): Promise<void> { state.value = await window.api.toggle(); }
async function resetTimer(): Promise<void> { state.value = await window.api.reset(); }
async function skipOrFinish(): Promise<void> { state.value = await window.api.skip(); }
async function onTagChange(e: Event): Promise<void> {
  state.value = await window.api.setTag((e.target as HTMLSelectElement).value);
}

function minimize(): void { void window.api.controlWindow('minimize'); }
function hideToTray(): void { void window.api.controlWindow('hide'); }
function openSettings(): void { void window.api.controlWindow('settings'); }
function openStats(): void { void window.api.controlWindow('stats'); }
function openTasks(): void { void window.api.controlWindow('tasks'); }
function openMini(): void { void window.api.controlWindow('mini'); }
async function clearActiveTask(): Promise<void> { state.value = await window.api.setActiveTask(null); }

// 打断记录
const showInterrupt = ref(false);
const interruptReason = ref('被叫走');
const interruptCustom = ref('');
const interruptMsg = ref('');

async function recordInterrupt(): Promise<void> {
  const reason = interruptReason.value === '其他' ? interruptCustom.value.trim() : interruptReason.value;
  if (!reason) return;
  await window.api.recordInterruption(reason, state.value.tag, state.value.activeTaskId);
  showInterrupt.value = false;
  interruptCustom.value = '';
  interruptMsg.value = `已记录打断：${reason}`;
  setTimeout(() => (interruptMsg.value = ''), 3000);
}

let audioCtx: AudioContext | null = null;
const TONE_FREQ: Record<string, number> = { low: 523, mid: 784, high: 1046 };
function beep(): void {
  const cfg = state.value.config;
  if (!cfg.soundEnabled || cfg.soundVolume <= 0) return;
  try {
    audioCtx ??= new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = TONE_FREQ[cfg.soundTone] ?? 784;
    gain.gain.setValueAtTime((cfg.soundVolume / 100) * 0.5, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
  } catch { /* 无声也能用 */ }
}

watch(() => state.value.phase, (n, p) => { if (p && n !== p) beep(); });
watch(() => state.value.config.theme, (t) => applyTheme(t)); // 主题变更即时生效

onMounted(async () => {
  window.api.onTick((s) => (state.value = s));
  state.value = await window.api.getState();
  versions.value = await window.api.getVersion();
});
</script>

<template>
  <div class="window" :style="{ '--accent': phaseMeta.color }">
    <header class="titlebar">
      <span class="app-title">🍅 番茄时钟 <em class="ver">v{{ versions.app || '…' }}</em></span>
      <div class="win-btns">
        <button class="win-btn" title="最小化" @click="minimize">─</button>
        <button class="win-btn close" title="关闭到托盘（托盘可退出）" @click="hideToTray">✕</button>
      </div>
    </header>

    <div class="body">
      <div class="ring-wrap">
        <svg class="ring" viewBox="0 0 200 200">
          <circle class="ring-bg" cx="100" cy="100" r="90" />
          <circle
            class="ring-fg"
            cx="100"
            cy="100"
            r="90"
            :stroke-dasharray="CIRCUMFERENCE"
            :stroke-dashoffset="CIRCUMFERENCE * (1 - progress)"
          />
        </svg>
        <div class="ring-center">
          <span class="phase-badge">{{ state.mode === 'countup' ? '正计时' : phaseMeta.label }}</span>
          <div class="time">{{ timeText }}</div>
        </div>
      </div>

      <div v-if="state.activeTaskId" class="active-task">
        🎯 {{ state.activeTaskTitle }}
        <button class="chip-x" title="解除任务绑定" @click="clearActiveTask">✕</button>
      </div>

      <div class="tag-row">
        <label class="tag-pick">
          标签
          <select :value="state.tag" @change="onTagChange">
            <option v-for="t in state.config.tags" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <button class="warn-btn" @click="showInterrupt = !showInterrupt">⚠ 打断</button>
      </div>

      <div v-if="showInterrupt" class="interrupt-form">
        <select v-model="interruptReason">
          <option>被叫走</option>
          <option>看手机</option>
          <option>临时会议</option>
          <option>休息延长</option>
          <option>其他</option>
        </select>
        <input v-if="interruptReason === '其他'" v-model="interruptCustom" placeholder="原因" maxlength="50" />
        <button class="primary sm" @click="recordInterrupt">记录</button>
      </div>
      <p v-if="interruptMsg" class="toast">{{ interruptMsg }}</p>

      <div class="controls">
        <button class="primary" @click="toggleTimer">{{ state.running ? '暂停' : '开始' }}</button>
        <button @click="resetTimer">重置</button>
        <button @click="skipOrFinish">{{ state.mode === 'countup' ? '完成' : '跳过' }}</button>
      </div>

      <div class="goal">
        <div class="goal-text">
          今日 <b>{{ state.completedPomodoros }}</b>
          <template v-if="state.config.goalPomodoros > 0"> / {{ state.config.goalPomodoros }} 个番茄</template>
          <template v-else> 个番茄</template>
          · 本轮 {{ state.workCountInSet }}/{{ state.config.longBreakEvery }}
        </div>
        <div v-if="state.config.goalPomodoros > 0" class="goal-bar">
          <div class="goal-fill" :style="{ width: goalPercent + '%' }" />
        </div>
      </div>

      <div class="quick-row">
        <button @click="openTasks">☰ 任务</button>
        <button @click="openSettings">⚙ 设置</button>
        <button @click="openStats">📊 统计</button>
        <button @click="openMini">📌 迷你</button>
      </div>
    </div>
  </div>
</template>
