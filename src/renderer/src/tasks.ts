import './index.css';
import type { Task } from '../../shared/types';
import { applyThemeFromConfig } from './theme';

void applyThemeFromConfig();

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const PRI: Record<string, string> = { high: '#e74c3c', medium: '#e67e22', low: '#95a5a6' };
const PRI_TXT: Record<string, string> = { high: '高', medium: '中', low: '低' };
const REP_TXT: Record<string, string> = { none: '', daily: '每天', weekly: '每周', monthly: '每月' };

let tasks: Task[] = [];
let expanded: string | null = null;
let activeTaskId: string | null = null;
let editingId: string | null = null;

function today(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}

function render(): void {
  $('list').innerHTML = tasks
    .map((t) => {
      if (editingId === t.id) {
        return `<div class="task is-editing">
          <div class="task-add">
            <input class="edit-title" value="${esc(t.title)}" maxlength="100">
            <div class="task-add-row">
              <select class="edit-pri">
                <option value="high" ${t.priority === 'high' ? 'selected' : ''}>高</option>
                <option value="medium" ${t.priority === 'medium' ? 'selected' : ''}>中</option>
                <option value="low" ${t.priority === 'low' ? 'selected' : ''}>低</option>
              </select>
              <input class="edit-due" type="date" value="${t.dueDate ?? ''}">
              <select class="edit-rep">
                <option value="none" ${t.repeat === 'none' ? 'selected' : ''}>不重复</option>
                <option value="daily" ${t.repeat === 'daily' ? 'selected' : ''}>每天</option>
                <option value="weekly" ${t.repeat === 'weekly' ? 'selected' : ''}>每周</option>
                <option value="monthly" ${t.repeat === 'monthly' ? 'selected' : ''}>每月</option>
              </select>
              <button class="primary" data-save="${t.id}">保存</button>
              <button data-cancel="1">取消</button>
            </div>
          </div>
        </div>`;
      }
      const overdue = t.dueDate !== null && !t.done && t.dueDate < today();
      const subs = expanded === t.id
        ? `<div class="subs">
            ${t.subtasks.map((s) => `<label class="sub"><input type="checkbox" data-sub="${t.id}:${s.id}" ${s.done ? 'checked' : ''}> <span class="${s.done ? 'done' : ''}">${esc(s.title)}</span></label>`).join('')}
            <div class="sub-add"><input data-subinput="${t.id}" placeholder="加子任务，回车"><button data-subbtn="${t.id}">+</button></div>
          </div>`
        : '';
      return `<div class="task ${t.done ? 'is-done' : ''} ${activeTaskId === t.id ? 'is-active' : ''}">
        <div class="task-row">
          <input type="checkbox" data-done="${t.id}" ${t.done ? 'checked' : ''}>
          <span class="task-title" data-expand="${t.id}">${esc(t.title)}</span>
          <span class="pri" style="background:${PRI[t.priority]}">${PRI_TXT[t.priority]}</span>
          ${t.dueDate ? `<span class="due ${overdue ? 'over' : ''}">${t.dueDate.slice(5)}${REP_TXT[t.repeat] ? '·' + REP_TXT[t.repeat] : ''}</span>` : REP_TXT[t.repeat] ? `<span class="due">${REP_TXT[t.repeat]}</span>` : ''}
          <span class="pomo">🍅${t.pomodoros} · ${t.minutes}m</span>
          <button class="mini-act" data-start="${t.id}" title="绑定并开始番茄">▶</button>
          <button class="mini-act" data-edit="${t.id}" title="编辑">✎</button>
          <button class="mini-act" data-del="${t.id}" title="删除">✕</button>
        </div>
        ${subs}
      </div>`;
    })
    .join('');
}

async function refresh(): Promise<void> {
  const [list, state] = await Promise.all([window.api.listTasks(), window.api.getState()]);
  tasks = list;
  activeTaskId = state.activeTaskId;
  render();
}

// 统一错误出口：处理器异常必须可见（曾是「点了没反应」的静默死因）
function showError(err: unknown): void {
  const msg = (err as Error)?.message ?? String(err);
  console.error('[任务面板]', err);
  const el = $('msg');
  el.textContent = `出错了：${msg}`;
  el.style.color = '#c0392b';
}

// IME 安全：输入法组合期禁止触发刷新（中文输入下重建 DOM 会卡死输入/界面）
function isComposing(e: Event): boolean {
  return (e as KeyboardEvent).isComposing === true;
}

let busy = false;
async function run(fn: () => Promise<void>): Promise<void> {
  if (busy) return; // 防双击/连点叠加
  busy = true;
  try {
    await fn();
  } catch (err) {
    showError(err);
  } finally {
    busy = false;
  }
}

$<HTMLButtonElement>('add').addEventListener('click', () =>
  run(async () => {
    const title = $<HTMLInputElement>('title').value.trim();
    if (!title) return;
    await window.api.addTask({
      title,
      priority: ($<HTMLSelectElement>('priority').value as 'high' | 'medium' | 'low'),
      dueDate: $<HTMLInputElement>('due').value || null,
      repeat: ($<HTMLSelectElement>('repeat').value as 'none' | 'daily' | 'weekly' | 'monthly'),
    });
    const input = $<HTMLInputElement>('title');
    input.value = '';
    input.blur(); // 先离开输入框再重建 DOM，避开 IME 组合态
    await refresh();
    $<HTMLElement>('msg').style.color = '';
    $<HTMLElement>('msg').textContent = '已添加';
  }),
);

$<HTMLInputElement>('title').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || isComposing(e)) return;
  $<HTMLButtonElement>('add').click();
});

$('list').addEventListener('click', (e) =>
  run(async () => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-done],[data-expand],[data-del],[data-start],[data-subbtn],[data-edit],[data-save],[data-cancel]',
    );
    if (!el) return;
    if (el.dataset.done) await window.api.toggleTaskDone(el.dataset.done);
    else if (el.dataset.edit) {
      editingId = el.dataset.edit;
      render();
      return;
    } else if (el.dataset.save) {
      const card = el.closest('.task') as HTMLElement;
      const title = card.querySelector<HTMLInputElement>('.edit-title')?.value.trim();
      if (!title) {
        showError(new Error('标题不能为空'));
        return;
      }
      await window.api.updateTask(el.dataset.save, {
        title,
        priority: card.querySelector<HTMLSelectElement>('.edit-pri')?.value as 'high' | 'medium' | 'low',
        dueDate: card.querySelector<HTMLInputElement>('.edit-due')?.value || null,
        repeat: card.querySelector<HTMLSelectElement>('.edit-rep')?.value as 'none' | 'daily' | 'weekly' | 'monthly',
      });
      editingId = null;
    } else if (el.dataset.cancel) {
      editingId = null;
    } else if (el.dataset.expand) {
      expanded = expanded === el.dataset.expand ? null : el.dataset.expand;
    } else if (el.dataset.del) {
      await window.api.deleteTask(el.dataset.del);
    } else if (el.dataset.start) {
      await window.api.setActiveTask(el.dataset.start);
      await window.api.start();
      $<HTMLElement>('msg').style.color = '';
      $<HTMLElement>('msg').textContent = '已绑定任务并开始计时';
      window.close();
      return;
    } else if (el.dataset.subbtn) {
      const input = document.querySelector<HTMLInputElement>(`[data-subinput="${el.dataset.subbtn}"]`);
      if (input?.value.trim()) {
        await window.api.addSubtask(el.dataset.subbtn, input.value.trim());
        expanded = el.dataset.subbtn;
      }
    }
    await refresh();
  }),
);

$('list').addEventListener('change', (e) =>
  run(async () => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-sub]');
    if (!el?.dataset.sub) return;
    const [taskId, subId] = el.dataset.sub.split(':');
    await window.api.toggleSubtask(taskId, subId);
    await refresh();
  }),
);

$('list').addEventListener('keydown', (e) =>
  run(async () => {
    const target = e.target as HTMLInputElement;
    if (e.key !== 'Enter' || isComposing(e) || !target.dataset.subinput) return;
    if (target.value.trim()) {
      await window.api.addSubtask(target.dataset.subinput, target.value.trim());
      expanded = target.dataset.subinput;
      target.blur();
      await refresh();
    }
  }),
);

void refresh().catch(showError);
