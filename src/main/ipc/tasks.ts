import { ipcMain } from 'electron';
import { logger } from '../logger';
import {
  loadTasks, addTask, updateTask, deleteTask, toggleTaskDone, addSubtask, toggleSubtask,
} from '../store';
import type { Task, Priority, Repeat } from '../../shared/types';

const PRIORITIES = new Set(['high', 'medium', 'low']);
const REPEATS = new Set(['none', 'daily', 'weekly', 'monthly']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateTitle(title: unknown): string {
  if (typeof title !== 'string' || title.trim().length === 0 || title.length > 100) {
    throw new Error('非法参数：标题须为 1~100 字符');
  }
  return title.trim();
}

function validatePatch(patch: Record<string, unknown>): Partial<Pick<Task, 'title' | 'priority' | 'dueDate' | 'repeat'>> {
  const out: Partial<Pick<Task, 'title' | 'priority' | 'dueDate' | 'repeat'>> = {};
  if (patch.title !== undefined) out.title = validateTitle(patch.title);
  if (patch.priority !== undefined) {
    if (!PRIORITIES.has(patch.priority as string)) throw new Error('非法参数：priority');
    out.priority = patch.priority as Priority;
  }
  if (patch.dueDate !== undefined) {
    if (patch.dueDate !== null && typeof patch.dueDate === 'string' && !DATE_RE.test(patch.dueDate)) {
      throw new Error('非法参数：dueDate');
    }
    out.dueDate = patch.dueDate as string | null;
  }
  if (patch.repeat !== undefined) {
    if (!REPEATS.has(patch.repeat as string)) throw new Error('非法参数：repeat');
    out.repeat = patch.repeat as Repeat;
  }
  return out;
}

export function registerTasksIpc(): void {
  ipcMain.handle('tasks:list', (): Task[] => loadTasks());

  ipcMain.handle('tasks:add', (_e, input: unknown): Task => {
    const data = (input ?? {}) as Record<string, unknown>;
    const title = validateTitle(data.title);
    const patch = validatePatch(data);
    const task = addTask({ title, ...patch });
    logger.info('新增任务', { title });
    return task;
  });

  ipcMain.handle('tasks:update', (_e, id: unknown, patch: unknown): Task => {
    if (typeof id !== 'string') throw new Error('非法参数');
    return updateTask(id, validatePatch((patch ?? {}) as Record<string, unknown>));
  });

  ipcMain.handle('tasks:delete', (_e, id: unknown): boolean => {
    if (typeof id !== 'string') throw new Error('非法参数');
    deleteTask(id);
    logger.info('删除任务', { id });
    return true;
  });

  ipcMain.handle('tasks:toggleDone', (_e, id: unknown) => {
    if (typeof id !== 'string') throw new Error('非法参数');
    return toggleTaskDone(id);
  });

  ipcMain.handle('tasks:addSubtask', (_e, taskId: unknown, title: unknown): Task => {
    if (typeof taskId !== 'string') throw new Error('非法参数');
    return addSubtask(taskId, validateTitle(title));
  });

  ipcMain.handle('tasks:toggleSubtask', (_e, taskId: unknown, subId: unknown) => {
    if (typeof taskId !== 'string' || typeof subId !== 'string') throw new Error('非法参数');
    return toggleSubtask(taskId, subId);
  });
}
