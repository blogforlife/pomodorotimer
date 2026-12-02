// 主题应用：light / dark / system（system 在加载时解析，OS 切换后重开窗口生效）
export type Theme = 'light' | 'dark' | 'system';

export function applyTheme(theme: Theme): void {
  const resolved: 'light' | 'dark' = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme;
  document.documentElement.dataset.theme = resolved;
}

export async function applyThemeFromConfig(): Promise<void> {
  const s = await window.api.getState();
  applyTheme(s.config.theme);
}
