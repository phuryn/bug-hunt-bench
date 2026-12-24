// Widths and colours by CSSOM: the site's CSP allows no inline style. The numbers are already in the HTML.
import { runColor, initTheme } from './theme.js?v=be65e559b7';
import './nav.js?v=be65e559b7';
const paint = () => {
  document.querySelectorAll('[data-c]').forEach((e) => e.style.setProperty('background-color', runColor(e.dataset.c)));
  document.querySelectorAll('[data-w]').forEach((e) => e.style.setProperty('width', `calc((100% - var(--reserve)) * ${e.dataset.w})`));
};
initTheme?.(paint); paint();
document.documentElement.classList.remove('is-loading');
