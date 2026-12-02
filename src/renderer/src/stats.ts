import './index.css';
import type { StatsSummary } from '../../shared/types';
import { applyThemeFromConfig } from './theme';

void applyThemeFromConfig();

document.getElementById('csv')?.addEventListener('click', async () => {
  const msg = document.getElementById('csv-msg')!;
  try {
    const path = await window.api.exportStatsCsv();
    msg.textContent = path ? `已导出到：${path}` : '已取消';
  } catch (err) {
    msg.textContent = `导出失败：${(err as Error).message}`;
  }
});

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}

function renderDonut(byTag: StatsSummary['byTag']): void {
  const entries = Object.entries(byTag).sort((a, b) => b[1].minutes - a[1].minutes);
  const total = entries.reduce((a, [, v]) => a + v.minutes, 0);
  const svg = $('donut');
  const legend = $('donut-legend');
  if (!total) {
    svg.innerHTML = '<circle cx="60" cy="60" r="46" fill="none" stroke="#eee7dd" stroke-width="16"/>';
    legend.innerHTML = '<div style="color:#a89e91">暂无数据</div>';
    return;
  }
  const colors = ['#e74c3c', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad', '#16a085', '#7f8c8d'];
  const R = 46;
  const CIRC = 2 * Math.PI * R;
  let acc = 0;
  const segs = entries.map(([, v], i) => {
    const frac = v.minutes / total;
    const seg = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="16"
      stroke-dasharray="${frac * CIRC} ${CIRC}" stroke-dashoffset="${-acc * CIRC}" transform="rotate(-90 60 60)"/>`;
    acc += frac;
    return seg;
  });
  svg.innerHTML = segs.join('');
  legend.innerHTML = entries
    .map(([name, v], i) => {
      const pct = Math.round((v.minutes / total) * 100);
      return `<div class="legend-row"><i style="background:${colors[i % colors.length]}"></i><span>${esc(name)}</span><b>${v.minutes}m · ${pct}%</b></div>`;
    })
    .join('');
}

function renderHeat(heat: StatsSummary['heat']): void {
  const max = Math.max(1, ...heat.map((h) => h.minutes));
  $('heat').innerHTML = heat
    .map((h) => {
      const level = h.minutes === 0 ? 0 : h.minutes < max * 0.25 ? 1 : h.minutes < max * 0.5 ? 2 : h.minutes < max * 0.8 ? 3 : 4;
      return `<i class="lv${level}" title="${h.date} · ${h.minutes} 分钟"></i>`;
    })
    .join('');
}

void window.api.getStats().then((s) => {
  $('today-minutes').textContent = String(s.today.focusMinutes);
  $('today-pomo').textContent = String(s.today.completed);
  $('today-countup').textContent = String(s.today.countupSessions);
  $('today-int').textContent = String(s.interruptions.todayCount);

  $('week-min').textContent = String(s.week.minutes);
  $('week-pomo').textContent = String(s.week.completed);
  $('month-min').textContent = String(s.month.minutes);
  $('month-pomo').textContent = String(s.month.completed);
  $('year-min').textContent = String(s.year.minutes);
  $('year-pomo').textContent = String(s.year.completed);

  renderHeat(s.heat);
  renderDonut(s.byTag);

  const tasks = Object.entries(s.byTask).sort((a, b) => b[1].minutes - a[1].minutes);
  $('by-task').innerHTML = tasks.length
    ? tasks.map(([, v]) => `<div class="tag-line"><span>${esc(v.title)}</span><b>🍅${v.pomodoros} · ${v.minutes} 分钟</b></div>`).join('')
    : '<div style="color:#a89e91">暂无绑定任务的计时</div>';

  $('int-total').textContent = String(s.interruptions.total);
  $('int-list').innerHTML = s.interruptions.recent.length
    ? s.interruptions.recent
        .map((i) => `<div class="tag-line"><span>${esc(i.reason)}</span><b>${i.date.slice(5)} ${i.at.slice(11, 16)}</b></div>`)
        .join('')
    : '<div style="color:#a89e91">暂无记录</div>';

  const max = Math.max(1, ...s.days.map((d) => d.minutes));
  $('days').innerHTML = s.days
    .map(
      (d) =>
        `<div class="bar-row"><span class="d">${d.date.slice(5)}</span><div class="bar"><i style="width:${Math.round((d.minutes / max) * 100)}%"></i></div><span class="t">${d.minutes}</span></div>`,
    )
    .join('');
});
