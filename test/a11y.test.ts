// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { hideToast, showToast } from '../src/content/toast';

// The code part of the §8.6 audit. A real keyboard and screen-reader run in Chrome is in §16 (not run).
const read = (p: string) => readFileSync(p, 'utf8');
const files = (dir: string, ext: RegExp): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`, ext) : ext.test(e.name) ? [`${dir}/${e.name}`] : []));
const source = files('src', /\.(ts|css|html)$/);
const html = (p: string) => new DOMParser().parseFromString(read(p).replace(/<link[^>]*>/g, ''), 'text/html');

afterEach(() => { hideToast(); document.body.innerHTML = ''; });

describe('keyboard (§8.6)', () => {
  it('no positive tabindex anywhere: the tab order is the document order', () => {
    for (const f of source) expect(read(f), f).not.toMatch(/tabindex\s*=\s*["']?[1-9]/i);
  });

  it('the only element made focusable by tabindex is the scrollable row list, which has a role and a name', () => {
    for (const f of ['src/popup/popup.html', 'src/options/options.html']) {
      for (const el of html(f).querySelectorAll('[tabindex]')) {
        expect(el.id, f).toBe('rows');
        expect(el.getAttribute('tabindex')).toBe('0');
        expect(el.getAttribute('role')).toBe('region');
        expect(el.getAttribute('aria-labelledby')).toBe('rowsTitle');
      }
    }
  });

  it('every control is a native button, input, textarea or link: no clickable div or span', () => {
    for (const f of ['src/popup/popup.html', 'src/options/options.html']) {
      for (const el of html(f).querySelectorAll('[role="switch"], [role="button"], [onclick]')) expect(el.tagName, f).toBe('BUTTON');
    }
  });

  it('no focus outline is ever removed, and every outline width is 3 px', () => {
    for (const f of source.filter((x) => /\.(css|ts)$/.test(x))) {
      const css = read(f);
      expect(css, f).not.toMatch(/outline\s*:\s*(none|0)\b/);
      for (const m of css.matchAll(/(?<![-\w])outline\s*:\s*(\d+px)/g)) expect(m[1], f).toBe('3px');
    }
  });

  it('every focus ring on the extension pages is 3 px var(--ink), 2 px away (§8.6)', () => {
    const theme = read('src/shared/theme.css');
    expect(theme).toMatch(/:focus-visible\s*\{\s*outline:\s*3px solid var\(--ink\);\s*outline-offset:\s*2px/);
    for (const f of ['src/shared/theme.css', 'src/popup/popup.css', 'src/options/options.css']) {
      const css = read(f);
      for (const m of css.matchAll(/(?<![-\w])outline\s*:\s*([^;}]*)/g)) expect(m[1].trim(), f).toBe('3px solid var(--ink)');
      for (const m of css.matchAll(/outline-offset\s*:\s*([^;}]*)/g)) expect(m[1].trim(), f).toBe('2px');
      expect(css, f).not.toMatch(/outline-color/);
    }
  });

  it('no header is lime any more, so no ring needs a lime variant (D-28 is superseded)', () => {
    expect(read('src/options/options.html')).not.toContain('on-lime');
    expect(read('src/shared/theme.css')).not.toContain('on-lime');
  });

  it('inside the shadow roots: the toast Undo ring is #F4F7EA on its dark box; the mark button ring is ink on the light page and #F4F7EA on dark and on a compact card', () => {
    showToast({ text: 'Added', undoLabel: 'Undo', onUndo: () => {} });
    const toastCss = document.querySelector('watchmark-toast')!.shadowRoot!.querySelector('style')!.textContent!;
    expect(toastCss).toMatch(/\.undo:focus-visible\s*\{\s*outline:\s*3px solid #F4F7EA/);
    const button = read('src/content/button.ts');
    expect(button).toMatch(/\.btn:focus-visible\s*\{\s*outline:\s*3px solid var\(--wm-ring, #15180E\)/);
    expect(button).toMatch(/:host\(\[data-compact\]\) \.btn:focus-visible\s*\{\s*outline-color:\s*#F4F7EA/);
    expect(read('src/content/styles.ts')).toMatch(/--wm-ring:\s*#F4F7EA/);
  });
});

describe('screen reader (§8.6)', () => {
  it.each(['src/popup/popup.html', 'src/options/options.html'])('%s: every switch is a button with role=switch, aria-checked and a name', (f) => {
    const switches = [...html(f).querySelectorAll('[role="switch"]')];
    expect(switches.length).toBeGreaterThan(0);
    for (const s of switches) {
      expect(s.tagName).toBe('BUTTON');
      expect(['true', 'false']).toContain(s.getAttribute('aria-checked'));
      expect(s.getAttribute('aria-labelledby') ?? s.getAttribute('data-i18n-label'), s.id).toBeTruthy();
    }
  });

  it('the Detection test result is a polite live region', () => {
    expect(html('src/options/options.html').getElementById('testResult')!.getAttribute('aria-live')).toBe('polite');
  });
});

describe('prefers-reduced-motion (§8.6)', () => {
  it('on the extension pages, one rule turns off every transition and animation', () => {
    expect(read('src/shared/theme.css')).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*transition: none !important; animation: none !important/);
    for (const f of ['src/popup/popup.html', 'src/options/options.html']) expect(read(f)).toContain('../shared/theme.css');
  });

  it('on YouTube, the toast, the button, the badge and the page stylesheet have no animation or transition to turn off', () => {
    showToast({ text: 'Added' });
    expect(document.querySelector('watchmark-toast')!.shadowRoot!.querySelector('style')!.textContent).not.toMatch(/animation|transition|@keyframes/);
    for (const f of files('src/content', /\.ts$/)) expect(read(f), f).not.toMatch(/animation|transition|@keyframes/);
  });
});
