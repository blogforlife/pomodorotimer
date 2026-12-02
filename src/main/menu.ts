import { Menu } from 'electron';

// 不要应用菜单：快捷键由 window.ts 的 before-input-event 接管，入口 = 界面按钮 / 托盘 / 快捷键
export function setupMenu(): void {
  Menu.setApplicationMenu(null);
}
