import './index.css';
import type { AppSettings, TimerState } from '../../shared/types';
import { applyTheme } from './theme';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

function fill(s: TimerState): void {
  const c = s.config;
  $<HTMLInputElement>('work').value = String(c.workMinutes);
  $<HTMLInputElement>('short').value = String(c.shortBreakMinutes);
  $<HTMLInputElement>('long').value = String(c.longBreakMinutes);
  $<HTMLInputElement>('every').value = String(c.longBreakEvery);
  $<HTMLInputElement>('goal').value = String(c.goalPomodoros);
  $<HTMLInputElement>('autoNext').checked = c.autoStartNext;
  $<HTMLInputElement>('sound').checked = c.soundEnabled;
  $<HTMLInputElement>('hotkey').checked = c.globalHotkeyEnabled;
  $<HTMLInputElement>('login').checked = c.openAtLogin;
  $<HTMLInputElement>('volume').value = String(c.soundVolume);
  $<HTMLSelectElement>('tone').value = c.soundTone;
  $<HTMLTextAreaElement>('tags').value = c.tags.join(', ');
  const themeSel = $<HTMLSelectElement>('theme');
  if (themeSel) themeSel.value = c.theme;
  for (const r of document.getElementsByName('mode')) {
    const input = r as HTMLInputElement;
    input.checked = input.value === (s.mode ?? c.timerMode);
  }
}

function collect(): Partial<AppSettings> {
  return {
    workMinutes: Number($<HTMLInputElement>('work').value),
    shortBreakMinutes: Number($<HTMLInputElement>('short').value),
    longBreakMinutes: Number($<HTMLInputElement>('long').value),
    longBreakEvery: Number($<HTMLInputElement>('every').value),
    goalPomodoros: Number($<HTMLInputElement>('goal').value),
    autoStartNext: $<HTMLInputElement>('autoNext').checked,
    soundEnabled: $<HTMLInputElement>('sound').checked,
    globalHotkeyEnabled: $<HTMLInputElement>('hotkey').checked,
    openAtLogin: $<HTMLInputElement>('login').checked,
    soundVolume: Number($<HTMLInputElement>('volume').value),
    soundTone: $<HTMLSelectElement>('tone').value as AppSettings['soundTone'],
    timerMode: (document.querySelector('input[name=mode]:checked') as HTMLInputElement | null)?.value === 'countup' ? 'countup' : 'countdown',
    theme: ($<HTMLSelectElement>('theme')?.value ?? 'system') as AppSettings['theme'],
    tags: $<HTMLTextAreaElement>('tags').value
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20),
  };
}

async function save(): Promise<void> {
  try {
    const s = await window.api.setConfig(collect());
    fill(s);
    applyTheme(s.config.theme);
    $<HTMLElement>('msg').textContent = '已保存';
    window.close();
  } catch (err) {
    $<HTMLElement>('msg').textContent = `保存失败：${(err as Error).message}`;
  }
}

$<HTMLButtonElement>('preset-classic').addEventListener('click', () => {
  $<HTMLInputElement>('work').value = '25';
  $<HTMLInputElement>('short').value = '5';
  $<HTMLInputElement>('long').value = '15';
  $<HTMLInputElement>('every').value = '4';
  (document.querySelector('input[name=mode][value=countdown]') as HTMLInputElement).checked = true;
});
$<HTMLButtonElement>('preset-5217').addEventListener('click', () => {
  $<HTMLInputElement>('work').value = '52';
  $<HTMLInputElement>('short').value = '17';
  $<HTMLInputElement>('long').value = '17';
  $<HTMLInputElement>('every').value = '1';
  (document.querySelector('input[name=mode][value=countdown]') as HTMLInputElement).checked = true;
});
$<HTMLButtonElement>('preset-free').addEventListener('click', () => {
  (document.querySelector('input[name=mode][value=countup]') as HTMLInputElement).checked = true;
});
$<HTMLButtonElement>('save').addEventListener('click', () => void save());

// 数据备份
$<HTMLButtonElement>('export').addEventListener('click', async () => {
  const path = await window.api.exportData();
  $<HTMLElement>('backup-msg').textContent = path ? `已导出到：${path}` : '已取消';
});

$<HTMLButtonElement>('import').addEventListener('click', async () => {
  try {
    const result = await window.api.importData();
    if (result) {
      $<HTMLElement>('backup-msg').textContent =
        `导入成功：${result.sessions} 条计时 · ${result.tasks} 个任务 · ${result.interruptions} 条打断`;
    } else {
      $<HTMLElement>('backup-msg').textContent = '已取消';
    }
  } catch (err) {
    $<HTMLElement>('backup-msg').textContent = `导入失败：${(err as Error).message}`;
  }
});

$<HTMLButtonElement>('report').addEventListener('click', async () => {
  try {
    const dir = await window.api.generateReport();
    $<HTMLElement>('backup-msg').textContent = `AI 报告已生成：${dir}`;
  } catch (err) {
    $<HTMLElement>('backup-msg').textContent = `生成失败：${(err as Error).message}`;
  }
});

void window.api.getState().then((s) => {
  fill(s);
  applyTheme(s.config.theme);
});

// 关于区：版本信息
void window.api.getVersion().then((v) => {
  const appVer = document.getElementById('app-ver');
  if (appVer) appVer.textContent = `v${v.app}`;
  const rtVer = document.getElementById('rt-ver');
  if (rtVer) rtVer.textContent = `Electron ${v.electron} · Chromium ${v.chrome} · Node ${v.node}`;
});
