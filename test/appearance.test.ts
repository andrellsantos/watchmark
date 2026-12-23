// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, dimOpacity } from '../src/core/settings';
import type { Settings } from '../src/core/types';
import { appearanceView } from '../src/options/view';

vi.mock('../src/shared/handle', () => ({ loadHandle: async () => null, storeHandle: async () => {} }));

const withMode = (mode: Settings['mode']): Settings => ({ ...DEFAULTS, mode });

describe('dimOpacity (SA-2): the one strength-to-opacity formula, for the page and the preview', () => {
  it.each([[62, 0.38], [20, 0.8], [90, 0.1], [0, 1], [33, 0.67]])('%i%% -> %d', (strength, opacity) => {
    expect(dimOpacity(strength)).toBe(opacity);
  });
});

describe('appearanceView (SA-2, screen 12)', () => {
  it('dim: the strength and the badge options', () => {
    expect(appearanceView(withMode('dim'))).toEqual({ showStrength: true, showBadge: true });
  });
  it('badge only: only the badge options', () => {
    expect(appearanceView(withMode('badge'))).toEqual({ showStrength: false, showBadge: true });
  });
  it('hide: neither', () => {
    expect(appearanceView(withMode('hide'))).toEqual({ showStrength: false, showBadge: false });
  });
});

// ---- the page ----

let local: Record<string, unknown>;
let changed: ((c: Record<string, { newValue?: unknown }>, area: string) => void)[];

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const idle = () => new Promise((r) => setImmediate(r));
const saved = () => local.settings as Settings;
const radio = (name: string, value: string) => document.querySelector<HTMLInputElement>(`#tab-appearance input[name="${name}"][value="${value}"]`)!;
const pick = (name: string, value: string) => { const r = radio(name, value); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); };
const badge = () => ($('seenBadge') as HTMLElement).shadowRoot!;

async function boot(settings: Partial<Settings> = {}) {
  vi.resetModules();
  local = { settings: { ...DEFAULTS, ...settings } };
  changed = [];
  vi.stubGlobal('chrome', {
    // No runtime.onMessage on purpose: the page must not register one.
    runtime: { sendMessage: vi.fn(async () => ({})) },
    permissions: { request: vi.fn(async () => true) },
    storage: {
      local: {
        get: async (k: string | string[]) => Object.fromEntries([k].flat().filter((x) => x in local).map((x) => [x, local[x]])),
        set: async (o: Record<string, unknown>) => {
          Object.assign(local, o);
          changed.forEach((l) => l(Object.fromEntries(Object.keys(o).map((k) => [k, { newValue: o[k] }])), 'local'));
          await idle();
        },
      },
      onChanged: { addListener: (l: never) => { changed.push(l); }, removeListener: () => {} },
    },
  });
  history.replaceState(null, '', '/src/options/options.html#appearance');
  const doc = new DOMParser().parseFromString(readFileSync('src/options/options.html', 'utf8').replace(/<link[^>]*>/g, ''), 'text/html');
  document.body.innerHTML = doc.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '');
  await import('../src/options/options');
  await vi.waitFor(() => expect($('rowsTitle').textContent).not.toBe(''));
  await idle();
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('Appearance tab: the markup (SA-1 to SA-5, §8.3)', () => {
  it('SA-1: three mode radios in a fieldset with a legend, the saved one checked', async () => {
    await boot({ mode: 'badge' });
    const group = radio('mode', 'dim').closest('fieldset')!;
    expect(group.querySelector('legend')!.textContent).toBe('Thumbnail effect');
    expect([...group.querySelectorAll('label')].map((l) => l.textContent)).toEqual(['Dim', 'Badge only', 'Hide']);
    expect(radio('mode', 'badge').checked).toBe(true);
  });

  it('SA-2: the range runs 20 to 90 in steps of 1, has a name and a visible value', async () => {
    await boot();
    const range = $('strength') as HTMLInputElement;
    expect([range.type, range.min, range.max, range.step, range.value]).toEqual(['range', '20', '90', '1', '62']);
    expect(document.querySelector('label[for="strength"]')!.textContent).toBe('Dim strength');
    expect($('strengthValue').textContent).toBe('62%');
  });

  it('SA-3: the badge text has a label, maxlength 18 and the saved text', async () => {
    await boot({ badgeText: 'Visto' });
    const field = $('badgeText') as HTMLInputElement;
    expect(field.maxLength).toBe(18);
    expect(field.value).toBe('Visto');
    expect(document.querySelector('label[for="badgeText"]')!.textContent).toBe('Badge text');
  });

  it('SA-8, D-34: with no typed text the field and the preview show the language\'s default; an empty text stays empty', async () => {
    await boot();
    expect(($('badgeText') as HTMLInputElement).value).toBe('Seen');
    expect(badge().querySelector('.label')!.textContent).toBe('Seen');
    await boot({ language: 'pt-BR' });
    expect(($('badgeText') as HTMLInputElement).value).toBe('Já vi');
    expect(badge().querySelector('.label')!.textContent).toBe('Já vi');
    await boot({ badgeText: '' });
    expect(($('badgeText') as HTMLInputElement).value).toBe('');
  });

  it('SA-4: four colour radios in a fieldset, each with its visible name (colour is never the only signal)', async () => {
    await boot({ badgeColor: '#FF6FB5' });
    const group = radio('color', '#C8F04A').closest('fieldset')!;
    expect(group.querySelector('legend')!.textContent).toBe('Badge color');
    const rows = [...group.querySelectorAll('label')].map((l) => [l.querySelector('input')!.value, l.textContent]);
    expect(rows).toEqual([['#C8F04A', 'Lime'], ['#FF9A3D', 'Orange'], ['#FF6FB5', 'Pink'], ['#FFFFFF', 'White']]);
    expect(radio('color', '#FF6FB5').checked).toBe(true);
  });

  it('SA-5: four corner radios in a fieldset, each with its name', async () => {
    await boot({ badgeCorner: 'br' });
    const group = radio('corner', 'tl').closest('fieldset')!;
    expect(group.querySelector('legend')!.textContent).toBe('Badge corner');
    const rows = [...group.querySelectorAll('label')].map((l) => [l.querySelector('input')!.value, l.textContent]);
    expect(rows).toEqual([['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']]);
    expect(radio('corner', 'br').checked).toBe(true);
  });
});

describe('Appearance tab: what shows for each mode (SA-2, screen 12)', () => {
  it('dim: the strength and the badge options show', async () => {
    await boot({ mode: 'dim' });
    expect($('strengthField').hidden).toBe(false);
    expect($('badgeFields').hidden).toBe(false);
  });
  it('badge only: no strength', async () => {
    await boot({ mode: 'badge' });
    expect($('strengthField').hidden).toBe(true);
    expect($('badgeFields').hidden).toBe(false);
  });
  it('hide: only the effect is left, and the preview says where the card goes', async () => {
    await boot({ mode: 'hide' });
    expect($('strengthField').hidden).toBe(true);
    expect($('badgeFields').hidden).toBe(true);
    expect($('preview').dataset.mode).toBe('hide');
    expect($('hideNote').textContent).toBe('The card leaves the page and the next ones take its place.');
  });
});

describe('Appearance tab: settings save at once (SA-1 to SA-5)', () => {
  it('SA-1: a mode radio saves mode, and the controls follow', async () => {
    await boot();
    pick('mode', 'hide');
    await vi.waitFor(() => expect(saved().mode).toBe('hide'));
    await vi.waitFor(() => expect($('badgeFields').hidden).toBe(true));
  });

  it('SA-2: the range saves dimStrength when it is let go, and shows the value while it moves', async () => {
    await boot();
    const range = $('strength') as HTMLInputElement;
    range.value = '40';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('strengthValue').textContent).toBe('40%');
    expect(saved().dimStrength).toBe(62);
    range.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved().dimStrength).toBe(40));
  });

  it('SA-4: a colour radio saves badgeColor', async () => {
    await boot();
    pick('color', '#FF9A3D');
    await vi.waitFor(() => expect(saved().badgeColor).toBe('#FF9A3D'));
  });

  it('SA-5: a corner radio saves badgeCorner', async () => {
    await boot();
    pick('corner', 'bl');
    await vi.waitFor(() => expect(saved().badgeCorner).toBe('bl'));
  });

  it('SA-3: the text saves 300 ms after the last keystroke, and the box keeps what is typed', async () => {
    await boot();
    vi.useFakeTimers();
    const field = $('badgeText') as HTMLInputElement;
    field.value = 'Vis';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    vi.advanceTimersByTime(200);
    field.value = 'Visto';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    vi.advanceTimersByTime(299);
    expect(saved().badgeText).toBeNull(); // the default: nothing typed yet (SA-8)
    vi.advanceTimersByTime(1);
    vi.useRealTimers();
    await vi.waitFor(() => expect(saved().badgeText).toBe('Visto'));
  });

  it('SA-3: an empty text is saved as empty (the icon alone)', async () => {
    await boot();
    const field = $('badgeText') as HTMLInputElement;
    field.value = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('blur'));
    await vi.waitFor(() => expect(saved().badgeText).toBe(''));
  });
});

describe('Appearance tab: the preview (SA-6)', () => {
  it('uses renderBadge: the text, the colour and the corner come from the settings', async () => {
    await boot({ badgeText: 'Visto', badgeColor: '#FF6FB5', badgeCorner: 'br' });
    expect(badge().querySelector('.label')!.textContent).toBe('Visto');
    expect((badge().querySelector('.badge') as HTMLElement).style.getPropertyValue('--bg')).toBe('#FF6FB5');
    const host = $('seenBadge');
    expect(host.style.bottom).toBe('12px');
    expect(host.style.right).toBe('12px');
  });

  it('shows the badge text as text, never as markup (SP-2)', async () => {
    await boot({ badgeText: '<b>x</b>' });
    expect(badge().querySelector('.label')!.textContent).toBe('<b>x</b>');
    expect(badge().querySelector('b')).toBeNull();
  });

  it('an empty text leaves the check icon with the accessible name "Seen" (SA-3)', async () => {
    await boot({ badgeText: '' });
    expect(badge().querySelector('.label')).toBeNull();
    expect(badge().querySelector('.badge')!.getAttribute('aria-label')).toBe('Seen');
  });

  it('follows the controls live, before anything is saved', async () => {
    await boot();
    const field = $('badgeText') as HTMLInputElement;
    field.value = 'Done';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    expect(badge().querySelector('.label')!.textContent).toBe('Done');
    expect(saved().badgeText).toBeNull(); // the default: nothing typed yet (SA-8)
  });

  it('dim: the seen sample takes the same opacity as the page; badge only does not dim', async () => {
    await boot({ dimStrength: 62 });
    expect($('seenArt').style.opacity).toBe(String(dimOpacity(62)));
    expect($('preview').dataset.mode).toBe('dim');
    const range = $('strength') as HTMLInputElement;
    range.value = '90';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('seenArt').style.opacity).toBe('0.1');
    pick('mode', 'badge');
    await vi.waitFor(() => expect($('preview').dataset.mode).toBe('badge'));
    expect($('seenArt').style.opacity).toBe('');
  });

  it('hide: no badge in the preview', async () => {
    await boot({ mode: 'hide' });
    expect($('seenBadge').hidden).toBe(true);
  });

  it('the samples are drawn with CSS: no <img>, no remote URL (the screens belong to a channel)', async () => {
    await boot();
    expect($('preview').querySelector('img, video, iframe, [src], [style*="url("]')).toBeNull();
    expect($('preview').innerHTML).not.toMatch(/https?:/);
    const css = readFileSync('src/options/options.css', 'utf8');
    expect(css).not.toMatch(/url\(\s*['"]?(https?:|data:)/);
    expect($('preview').querySelectorAll('.thumb')).toHaveLength(2);
  });
});

describe('Appearance tab: the range and the control in use (§8.3, Task 14 leftovers)', () => {
  it('the range has an aria-valuetext with the percent, kept in step with the value', async () => {
    await boot();
    const range = $('strength') as HTMLInputElement;
    expect(range.getAttribute('aria-valuetext')).toBe('62%');
    range.value = '40';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(range.getAttribute('aria-valuetext')).toBe('40%');
    expect($('strengthValue').textContent).toBe('40%');
  });

  it('a storage echo with the old value does not overwrite the text field in use', async () => {
    await boot({ badgeText: 'Seen' });
    const field = $('badgeText') as HTMLInputElement;
    field.focus();
    expect(document.activeElement).toBe(field);
    field.value = 'Visto';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    changed.forEach((l) => l({ settings: { newValue: local.settings } }, 'local')); // still the old "Seen": the debounce has not saved yet
    await idle();
    expect(field.value).toBe('Visto');
    expect(badge().querySelector('.label')!.textContent).toBe('Visto');
  });

  it('control: a field that is not in use follows the stored value', async () => {
    await boot({ badgeText: 'Seen' });
    const field = $('badgeText') as HTMLInputElement;
    expect(document.activeElement).not.toBe(field);
    local.settings = { ...saved(), badgeText: 'Visto' };
    changed.forEach((l) => l({ settings: { newValue: local.settings } }, 'local'));
    await vi.waitFor(() => expect(field.value).toBe('Visto'));
  });
});
