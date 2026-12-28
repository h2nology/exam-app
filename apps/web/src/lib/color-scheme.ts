/** 跟随系统的深浅设置。主题用 html 的 dark 类切换 */
export function followSystemColorScheme(): void {
  const query = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.classList.toggle('dark', query.matches);
  };
  apply();
  query.addEventListener('change', apply);
}
