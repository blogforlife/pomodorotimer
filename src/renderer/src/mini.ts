import './index.css';
import type { TimerState } from '../../shared/types';

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const COLORS: Record<string, string> = { work: '#e74c3c', shortBreak: '#27ae60', longBreak: '#2980b9' };

function render(s: TimerState): void {
  $('phase').textContent = s.mode === 'countup' ? '正计时' : s.phaseLabel;
  const ms = s.mode === 'countup' ? s.elapsedMs : s.remainingMs;
  const total = Math.ceil(Math.max(0, ms) / 1000);
  $('time').textContent = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  $('toggle').textContent = s.running ? '⏸' : '▶';

  const minutes =
    s.phase === 'work' ? s.config.workMinutes
      : s.phase === 'shortBreak' ? s.config.shortBreakMinutes : s.config.longBreakMinutes;
  const pct = s.mode === 'countup' ? 100 : Math.round((1 - s.remainingMs / (minutes * 60000)) * 100);
  ($('fill') as HTMLElement).style.width = `${Math.min(100, Math.max(0, pct))}%`;

  document.body.style.setProperty('--accent', COLORS[s.phase] ?? COLORS.work);
}

window.api.onTick(render);
void window.api.getState().then(render);

$('toggle').addEventListener('click', () => void window.api.toggle());
$('skip').addEventListener('click', () => void window.api.skip());
$('close').addEventListener('click', () => window.close());
