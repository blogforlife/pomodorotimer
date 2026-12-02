// @vitest-environment happy-dom
// 任务面板 UI 冒烟：模拟全部点击路径，捕获模块级/处理器级异常（复现「点击卡死」）
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Task, TimerState } from '../src/shared/types';

const task: Task = {
  id: 't1', title: '写周报', priority: 'high', dueDate: '2026-12-31', repeat: 'daily',
  subtasks: [{ id: 's1', title: '找素材', done: false }],
  done: false, createdAt: '', pomodoros: 2, minutes: 50,
};

const state = {
  activeTaskId: null as string | null,
  activeTaskTitle: '',
  config: { theme: 'light' },
} as unknown as TimerState;

function buildDom(): void {
  document.body.innerHTML = `
    <header class="titlebar"><span class="app-title">任务</span></header>
    <div class="panel-body">
      <div class="task-add">
        <input id="title" value="新任务" />
        <div class="task-add-row">
          <select id="priority"><option value="high">高</option></select>
          <input id="due" type="date" value="2026-12-31" />
          <select id="repeat"><option value="daily">每天</option></select>
          <button id="add" class="primary">添加</button>
        </div>
      </div>
      <div id="list"></div>
      <p class="msg" id="msg"></p>
    </div>`;
}

const api = {
  listTasks: vi.fn(async () => [task]),
  getState: vi.fn(async () => state),
  addTask: vi.fn(async (input: unknown) => ({ ...task, ...(input as object) })),
  updateTask: vi.fn(async () => task),
  deleteTask: vi.fn(async () => true),
  toggleTaskDone: vi.fn(async () => task),
  addSubtask: vi.fn(async () => task),
  toggleSubtask: vi.fn(async () => task),
  setActiveTask: vi.fn(async () => state),
  start: vi.fn(async () => state),
};

async function flush(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
}

async function loadPanel(): Promise<void> {
  vi.resetModules();
  buildDom();
  (window as unknown as { api: typeof api }).api = api;
  await import('../src/renderer/src/tasks');
  await flush();
}

function click(sel: string): void {
  const el = document.querySelector<HTMLElement>(sel);
  expect(el, `找不到元素: ${sel}`).toBeTruthy();
  el!.dispatchEvent(new Event('click', { bubbles: true }));
}

beforeEach(() => {
  for (const fn of Object.values(api)) {
    if (typeof fn === 'function' && 'mockClear' in fn) fn.mockClear();
  }
  state.activeTaskId = null;
});

describe('任务面板点击冒烟', () => {
  it('模块加载 + 列表渲染不抛异常', async () => {
    await loadPanel();
    expect(document.getElementById('list')!.innerHTML).toContain('写周报');
    // 子任务默认折叠（点标题展开后才可见）
  });

  it('添加任务：调用 addTask 并刷新', async () => {
    await loadPanel();
    click('#add');
    await flush();
    expect(api.addTask).toHaveBeenCalledTimes(1);
  });

  it('勾选完成：调用 toggleTaskDone', async () => {
    await loadPanel();
    click('[data-done]');
    await flush();
    expect(api.toggleTaskDone).toHaveBeenCalledWith('t1');
  });

  it('编辑保存路径：✎ → 保存 → updateTask', async () => {
    await loadPanel();
    click('[data-edit]');
    await flush();
    expect(document.querySelector('.edit-title')).toBeTruthy();
    click('[data-save]');
    await flush();
    expect(api.updateTask).toHaveBeenCalledTimes(1);
  });

  it('编辑取消路径', async () => {
    await loadPanel();
    click('[data-edit]');
    await flush();
    click('[data-cancel]');
    await flush();
    expect(document.querySelector('.edit-title')).toBeFalsy();
  });

  it('展开 + 勾选子任务 + 添加子任务', async () => {
    await loadPanel();
    click('[data-expand]');
    await flush();
    expect(document.querySelector('[data-sub]')).toBeTruthy();
    const input = document.querySelector<HTMLInputElement>('[data-subinput]')!;
    input.value = '粗剪';
    click('[data-subbtn]');
    await flush();
    expect(api.addSubtask).toHaveBeenCalledTimes(1);
    expect(api.addSubtask).toHaveBeenCalledWith('t1', '粗剪');
  });

  it('绑定任务并开始：setActiveTask + start', async () => {
    await loadPanel();
    click('[data-start]');
    await flush();
    expect(api.setActiveTask).toHaveBeenCalledWith('t1');
    expect(api.start).toHaveBeenCalledTimes(1);
  });

  it('删除任务', async () => {
    await loadPanel();
    click('[data-del]');
    await flush();
    expect(api.deleteTask).toHaveBeenCalledWith('t1');
  });
});
