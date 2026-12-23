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
    expect(appearanceView(withMode('dim'))).toEqual({ showStrength: true, showBadge: true, showHideNote: false });
  });
  it('badge only: only the badge options', () => {
    expect(appearanceView(withMode('badge'))).toEqual({ showStrength: false, showBadge: true, showHideNote: false });
  });
  it('hide: no options, the note instead', () => {
    expect(appearanceView(withMode('hide'))).toEqual({ showStrength: false, showBadge: false, showHideNote: true });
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
const badgeOf = (id: string) => ($(id) as HTMLElement).shadowRoot!;
const label = (id: string) => badgeOf(id).querySelector('.label')?.textContent;
const names = (sel: string) => [...document.querySelectorAll<HTMLInputElement>('#tab-appearance ' + sel)].map((r) => r.getAttribute('aria-label') ?? r.closest('label')!.textContent);
const store = (patch: Partial<Settings>) => { local.settings = { ...saved(), ...patch }; changed.forEach((l) => l({ settings: { newValue: local.settings } }, 'local')); };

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


describe('Cards: the effect control (SA-1, SA-7, image 12)', () => {
  it('one radio group of three, named in the language', async () => {
    await boot();
    const group = radio('mode', 'dim').closest('fieldset')!;
    const legend = group.querySelector('legend')!;
    expect(legend.textContent).toBe('Thumbnail effect');
    expect(legend.classList.contains('vh')).toBe(true); // visually hidden, still read
    expect(group.querySelectorAll('input[name="mode"]')).toHaveLength(3);
    expect(names('input[name="mode"]')).toEqual(['Dim', 'Badge only', 'Hide']);
    await boot({ language: 'pt-BR' });
    expect(names('input[name="mode"]')).toEqual(['Esmaecer', 'Só selo', 'Ocultar']);
  });

  it('the radios are clipped, not display:none (they stay in the keyboard order)', async () => {
    await boot();
    expect(radio('mode', 'dim').classList.contains('vh')).toBe(true);
    expect(readFileSync('src/options/options.css', 'utf8')).toMatch(/\.vh\s*\{[^}]*clip/);
    expect(readFileSync('src/options/options.css', 'utf8')).toMatch(/\.mode:has\(:focus-visible\)/);
  });

  it('choosing a card saves mode; the checked card has the selected class', async () => {
    await boot({ mode: 'badge' });
    const card = (v: string) => radio('mode', v).closest('label')!;
    expect(card('badge').classList.contains('selected')).toBe(true);
    expect(card('dim').classList.contains('selected')).toBe(false);
    pick('mode', 'hide');
    await vi.waitFor(() => expect(saved().mode).toBe('hide'));
    await vi.waitFor(() => expect(card('hide').classList.contains('selected')).toBe(true));
    expect(card('badge').classList.contains('selected')).toBe(false);
  });

  it('the Dim card is dimmed by dimOpacity and follows the range on input, before the save; Badge only is not', async () => {
    await boot();
    expect($('dimArt').style.opacity).toBe(String(dimOpacity(62)));
    expect($('dimArt').style.opacity).toBe('0.38');
    expect($('onlyArt').style.opacity).toBe('');
    const range = $('strength') as HTMLInputElement;
    range.value = '90';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('dimArt').style.opacity).toBe('0.1');
    expect(saved().dimStrength).toBe(62);
  });

  it('the badge in the Dim and Badge only cards follows the text, color and corner; Hide has none', async () => {
    await boot({ badgeText: 'Visto', badgeColor: '#FF6FB5', badgeCorner: 'br', mode: 'hide' });
    for (const id of ['dimBadge', 'onlyBadge']) {
      expect(label(id)).toBe('Visto');
      expect((badgeOf(id).querySelector('.badge') as HTMLElement).style.getPropertyValue('--bg')).toBe('#FF6FB5');
      expect([$(id).style.bottom, $(id).style.right]).toEqual(['12px', '12px']);
    }
    expect(radio('mode', 'hide').closest('label')!.querySelector('watchmark-badge')).toBeNull();
  });

  it('shows the badge text as text, never as markup (SP-2)', async () => {
    await boot({ badgeText: '<b>x</b>' });
    expect(label('dimBadge')).toBe('<b>x</b>');
    expect(badgeOf('dimBadge').querySelector('b')).toBeNull();
  });

  it('SA-9: the samples are drawn with CSS: no <img>, no src, no remote URL', async () => {
    await boot();
    const tab = $('tab-appearance');
    expect(tab.querySelector('img, video, iframe, [src], [style*="url("]')).toBeNull();
    expect(tab.innerHTML).not.toMatch(/https?:/);
    expect(readFileSync('src/options/options.css', 'utf8')).not.toMatch(/url\(\s*['"]?(https?:|data:)/);
    expect(tab.querySelectorAll('.sample .art')).toHaveLength(2); // one drawing, reused in two cards; Hide is an empty frame
    expect(tab.querySelectorAll('.sample.empty')).toHaveLength(1);
  });
});

describe('Rows: what shows for each mode (SA-2, images 12 to 14)', () => {
  const shown = () => [$('strengthField').hidden, $('badgeFields').hidden, $('hideNote').hidden];
  it('dim: strength and badge rows, no note', async () => {
    await boot({ mode: 'dim' });
    expect(shown()).toEqual([false, false, true]);
  });
  it('badge only: badge rows only', async () => {
    await boot({ mode: 'badge' });
    expect(shown()).toEqual([true, false, true]);
  });
  it('hide: no rows, the note under the cards', async () => {
    await boot({ mode: 'hide' });
    expect(shown()).toEqual([true, true, false]);
    expect($('hideNote').textContent).toBe('The card leaves the page and the next ones take its place.');
  });
  it('picking a card changes the rows', async () => {
    await boot();
    pick('mode', 'hide');
    await vi.waitFor(() => expect($('badgeFields').hidden).toBe(true));
  });
});

describe('Dim strength (SA-2)', () => {
  it('the range runs 20 to 90, has a label, a value and an aria-valuetext in step; it saves on change', async () => {
    await boot();
    const range = $('strength') as HTMLInputElement;
    expect([range.type, range.min, range.max, range.step, range.value]).toEqual(['range', '20', '90', '1', '62']);
    expect(document.querySelector('label[for="strength"]')!.textContent).toBe('Dim strength');
    expect($('strengthValue').textContent).toBe('62%');
    expect(range.getAttribute('aria-valuetext')).toBe('62%');
    range.value = '40';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect([$('strengthValue').textContent, range.getAttribute('aria-valuetext')]).toEqual(['40%', '40%']);
    expect(saved().dimStrength).toBe(62);
    range.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved().dimStrength).toBe(40));
  });

  it('the fill and the thumb are ink, not lime (lime on white is about 1.3:1; §8.6 needs 3:1)', () => {
    const css = readFileSync('src/options/options.css', 'utf8');
    expect(css).toMatch(/input\[type="range"\]\s*\{[^}]*accent-color:\s*var\(--ink\)/);
    expect(css).not.toMatch(/accent-color:\s*var\(--lime\)/);
  });
});

describe('Badge text (SA-8, D-34, LG-6)', () => {
  it('null: the field shows the language default and switches with the language', async () => {
    await boot();
    const field = $('badgeText') as HTMLInputElement;
    expect(field.value).toBe('Seen');
    expect(field.maxLength).toBe(18);
    expect(document.querySelector('label[for="badgeText"]')!.textContent).toBe('Badge text');
    store({ language: 'pt-BR' });
    await vi.waitFor(() => expect(field.value).toBe('Já vi'));
    expect(label('dimBadge')).toBe('Já vi');
    expect(saved().badgeText).toBeNull();
  });

  it('typing saves the typed text 300 ms after the last key; it stays after a language switch', async () => {
    await boot();
    vi.useFakeTimers();
    const field = $('badgeText') as HTMLInputElement;
    field.value = 'Assis';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    vi.advanceTimersByTime(200);
    field.value = 'Assistido';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    vi.advanceTimersByTime(299);
    expect(saved().badgeText).toBeNull();
    vi.advanceTimersByTime(1);
    vi.useRealTimers();
    await vi.waitFor(() => expect(saved().badgeText).toBe('Assistido'));
    store({ language: 'pt-BR' });
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('pt-BR'));
    expect(field.value).toBe('Assistido');
    expect(label('dimBadge')).toBe('Assistido');
  });

  it('clearing the field saves an empty text: the icon only, named with the default', async () => {
    await boot();
    const field = $('badgeText') as HTMLInputElement;
    field.value = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    expect(label('dimBadge')).toBeUndefined();
    expect(badgeOf('dimBadge').querySelector('.badge')!.getAttribute('aria-label')).toBe('Seen');
    field.dispatchEvent(new Event('blur'));
    await vi.waitFor(() => expect(saved().badgeText).toBe(''));
    expect(field.value).toBe('');
  });

  it('a storage echo does not overwrite the field while it has focus', async () => {
    await boot({ badgeText: 'Seen' });
    const field = $('badgeText') as HTMLInputElement;
    field.focus();
    field.value = 'Visto';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    store({});
    await idle();
    expect(field.value).toBe('Visto');
    expect(label('dimBadge')).toBe('Visto');
  });

  it('a field that is not in use follows the stored value', async () => {
    await boot({ badgeText: 'Seen' });
    store({ badgeText: 'Visto' });
    await vi.waitFor(() => expect(($('badgeText') as HTMLInputElement).value).toBe('Visto'));
  });
});

describe('Badge color and corner (SA-4, SA-5)', () => {
  it('four round swatches, each named in the language, in a labelled radio group', async () => {
    await boot({ badgeColor: '#FF6FB5' });
    expect([...document.querySelectorAll<HTMLInputElement>('#tab-appearance input[name="color"]')].map((r) => r.value)).toEqual(['#C8F04A', '#FF9A3D', '#FF6FB5', '#FFFFFF']);
    expect(names('input[name="color"]')).toEqual(['Lime', 'Orange', 'Pink', 'White']);
    expect(radio('color', '#FF6FB5').checked).toBe(true);
    expect(radio('color', '#C8F04A').closest('[role="radiogroup"]')!.getAttribute('aria-labelledby')).toBeTruthy();
    await boot({ language: 'pt-BR' });
    expect(names('input[name="color"]')).toEqual(['Limão', 'Laranja', 'Rosa', 'Branco']);
  });

  it('a swatch saves badgeColor', async () => {
    await boot();
    pick('color', '#FF9A3D');
    await vi.waitFor(() => expect(saved().badgeColor).toBe('#FF9A3D'));
  });

  it('the corner is a .seg; in English the visible label and the accessible name are the same', async () => {
    await boot({ badgeCorner: 'br' });
    const seg = radio('corner', 'tl').closest('.seg')!;
    expect(seg.getAttribute('role')).toBe('radiogroup');
    expect([...seg.querySelectorAll('label')].map((l) => l.textContent)).toEqual(['Top left', 'Top right', 'Bottom left', 'Bottom right']);
    expect(names('input[name="corner"]')).toEqual(['Top left', 'Top right', 'Bottom left', 'Bottom right']);
    expect(radio('corner', 'br').checked).toBe(true);
  });

  it('Portuguese: the visible label is short, the accessible name is the full one', async () => {
    await boot({ language: 'pt-BR' });
    const tl = radio('corner', 'tl');
    expect(tl.closest('label')!.querySelector('span')!.textContent).toBe('Alto esq.');
    expect(tl.getAttribute('aria-label')).toBe('Alto à esquerda');
    expect(names('input[name="corner"]')).toEqual(['Alto à esquerda', 'Alto à direita', 'Baixo à esquerda', 'Baixo à direita']);
  });

  it('a corner radio saves badgeCorner', async () => {
    await boot();
    pick('corner', 'bl');
    await vi.waitFor(() => expect(saved().badgeCorner).toBe('bl'));
  });
});

describe('Markup leftovers', () => {
  it('no `segmented` class and no .cols/.col wrapper inside this tab, and no dead CSS for `segmented`', () => {
    const html = readFileSync('src/options/options.html', 'utf8');
    const start = html.indexOf('id="tab-appearance"');
    const tab = html.slice(html.indexOf('>', start), html.indexOf('id="tab-detection"')); // the section itself is the page's one column, like the file tab
    expect(tab).not.toMatch(/segmented|class="cols?"/);
    expect(readFileSync('src/options/options.css', 'utf8')).not.toMatch(/\.segmented/);
  });
});
