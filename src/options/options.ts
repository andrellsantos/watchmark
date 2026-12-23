import { applyLanguage } from '../shared/i18n';
import { loadState, onState } from '../shared/storage';
import { initAppearanceTab } from './appearance-tab';
import { initDetectionTab } from './detection-tab';
import { initFileTab } from './file-tab';
import { tabFromHash } from './view';

// §7: each tab has its own URL, `options.html#file`, `#appearance` and `#detection`.
function route() {
  const tab = tabFromHash(location.hash);
  for (const e of document.querySelectorAll<HTMLElement>('main > [data-tab]')) e.hidden = e.dataset.tab !== tab;
  for (const a of document.querySelectorAll<HTMLElement>('nav a')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

async function init() {
  route();
  window.addEventListener('hashchange', route);
  const first = await loadState();
  applyLanguage(document, first.settings.language);
  const renders = [initFileTab(new URLSearchParams(location.search), first), initAppearanceTab(first), initDetectionTab(first)];
  let lang = first.settings.language;
  onState((s) => {
    if (s.settings.language !== lang) { lang = s.settings.language; applyLanguage(document, lang); } // LG-3, before the tabs write their computed text
    renders.forEach((r) => r(s));
  }); // D-04: every change, here or in the popup, arrives through storage
}

void init();
