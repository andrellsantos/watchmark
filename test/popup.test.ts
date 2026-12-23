// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/core/settings';
import type { Cache, Settings } from '../src/core/types';
import { EMPTY_CACHE } from '../src/shared/storage';
import { readAgo, readWhen } from '../src/core/i18n';
import { en } from '../src/core/strings/en';
import { countText, expiredBody, fileNote, pendingNote, popupView, videoCount } from '../src/popup/view';
import { onCount, onTabRemoved, refreshBadges } from '../src/background/badge';

const settings = (p: Partial<Settings> = {}): Settings => ({ ...DEFAULTS, ...p });
const ok: Cache = { text: '', name: 'seen.md', readAt: 1, state: 'ok' };
const view = (s: Partial<Settings>, cache: Cache, hasHandle: boolean, onYouTube = true) => popupView({ settings: settings(s), cache, hasHandle, onYouTube });

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('popupView (PO-5 to PO-8)', () => {
  const rows: [string, Partial<Settings>, Cache, boolean, boolean, string][] = [
    ['file without a handle', { source: 'file' }, EMPTY_CACHE, false, true, 'first-use'],
    ['url source with an empty url', { source: 'url', url: '' }, EMPTY_CACHE, false, true, 'first-use'],
    ['url source with a url', { source: 'url', url: 'https://example.com/a.md' }, ok, false, true, 'connected'],
    ['pasted text needs no handle', { source: 'text' }, EMPTY_CACHE, false, true, 'connected'],
    ['first-use before off', { source: 'file', enabled: false }, EMPTY_CACHE, false, true, 'first-use'],
    ['off', { enabled: false }, ok, true, true, 'off'],
    ['off before expired', { enabled: false }, { ...ok, state: 'expired' }, true, true, 'off'],
    ['off before not-youtube', { enabled: false }, ok, true, false, 'off'],
    ['expired', {}, { ...ok, state: 'expired' }, true, true, 'expired'],
    ['expired before not-youtube', {}, { ...ok, state: 'expired' }, true, false, 'expired'],
    ['expired applies to a file only', { source: 'url', url: 'https://example.com/a.md' }, { ...ok, state: 'expired' }, false, true, 'connected'],
    ['not on YouTube', {}, ok, true, false, 'not-youtube'],
    ['connected', {}, ok, true, true, 'connected'],
    ['a missing file keeps the connected view', {}, { ...ok, state: 'missing' }, true, true, 'connected'],
    ['a locked file keeps the connected view', {}, { ...ok, state: 'locked' }, true, true, 'connected'],
  ];
  it.each(rows)('%s → %s', (_name, s, cache, hasHandle, onYouTube, want) => {
    expect(view(s, cache, hasHandle, onYouTube)).toBe(want);
  });
});

describe('countText (PO-1, PO-5)', () => {
  it('PO-5: no count when off', () => expect(countText('en-US', 'off', { seen: 4, total: 9 })).toBeNull());
  it('no count in the other states', () => {
    for (const v of ['first-use', 'expired', 'not-youtube'] as const) expect(countText('en-US', v, { seen: 4, total: 9 })).toBeNull();
  });
  it('PO-1: "4" and "of 9 videos on this page already seen"', () => {
    expect(countText('en-US', 'connected', { seen: 4, total: 9 })).toEqual({ big: '4', rest: 'of 9 videos on this page already seen' });
    expect(countText('pt-BR', 'connected', { seen: 1234, total: 2000 })).toEqual({ big: '1.234', rest: 'de 2.000 vídeos desta página já vistos' });
  });
  it('before the page reports, it shows 0 of 0', () => {
    expect(countText('en-US', 'connected')).toEqual({ big: '0', rest: 'of 0 videos on this page already seen' });
  });
});

describe('readAgo and the file row (PO-4)', () => {
  it.each([[0, 'read just now'], [30e3, 'read just now'], [60e3, 'read 1 min ago'], [120e3, 'read 2 min ago'], [59 * 60e3, 'read 59 min ago'], [3600e3, 'read 1 h ago'], [3 * 3600e3, 'read 3 h ago'], [24 * 3600e3, 'read 1 d ago'], [2 * 86400e3, 'read 2 d ago']])(
    'readAgo %i ms → %s', (ms, text) => expect(readAgo('en-US', 1_000_000, 1_000_000 + ms)).toBe(text));
  it('videoCount is singular for 1', () => {
    expect([0, 1, 6, 1234].map((n) => videoCount('en-US', n))).toEqual(['0 videos', '1 video', '6 videos', '1,234 videos']);
    expect([0, 1, 6].map((n) => videoCount('pt-BR', n))).toEqual(['0 vídeos', '1 vídeo', '6 vídeos']);
  });
  it('fileNote names a missing or locked file, nothing else', () => {
    expect([fileNote('missing'), fileNote('locked'), fileNote('ok'), fileNote('error'), fileNote('none')]).toEqual(['errMissing', 'errLocked', null, null, null]);
  });
});

describe('pendingNote (PO-10)', () => {
  const file = { source: 'file', writeOnMark: true } as const;
  it('singular for 1, plural for more, nothing for 0', () => {
    expect(pendingNote('en-US', file, 1, 'seen.md')).toBe('1 mark waiting to be written to seen.md');
    expect(pendingNote('en-US', file, 3, 'seen.md')).toBe('3 marks waiting to be written to seen.md');
    expect(pendingNote('en-US', file, 0, 'seen.md')).toBeNull();
    expect(pendingNote('pt-BR', file, 3, 'seen.md')).toBe('3 marcações esperando para serem gravadas em seen.md');
  });
  it('with no file name yet it says "your list"', () => {
    expect(pendingNote('en-US', file, 1, '')).toBe('1 mark waiting to be written to your list');
    expect(pendingNote('en-US', file, 4, '')).toBe('4 marks waiting to be written to your list');
  });
  it('only for a file source', () => {
    expect(pendingNote('en-US', { source: 'url', writeOnMark: true }, 2, 'a.md')).toBeNull();
    expect(pendingNote('en-US', { source: 'text', writeOnMark: true }, 2, '')).toBeNull();
  });
  it('not while writing is off: nothing is waiting to be written then', () => {
    expect(pendingNote('en-US', { source: 'file', writeOnMark: false }, 2, 'seen.md')).toBeNull();
  });
});

describe('readWhen (PO-7, LG-7)', () => {
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime();
  const now = at(22, 10, 0);
  const sp = (s: string) => s.replace(/[\u202f\u00a0]/g, ' '); // ICU puts a narrow space before AM/PM
  it('today, yesterday and an older day, in local time', () => {
    expect(sp(readWhen('en-US', at(22, 8, 5), now))).toBe('today at 8:05 AM');
    expect(sp(readWhen('en-US', at(21, 21, 14), now))).toBe('yesterday at 9:14 PM');
    expect(sp(readWhen('en-US', at(19, 7, 30), now))).toBe('Dec 19, 2026 at 7:30 AM');
    expect(readWhen('pt-BR', at(22, 8, 5), now)).toBe('hoje às 8:05');
  });
});

describe('expiredBody (PO-7, FA-9)', () => {
  const at = new Date(2026, 11, 21, 21, 14).getTime();
  const now = new Date(2026, 11, 22, 10, 0).getTime();
  it('with a last read: the sentence names the file, when and how many', () => {
    expect(expiredBody('en-US', '\u2063', at, now, 2).replace(/\u202f/g, ' ')).toBe('Until then, the page uses the last read of \u2063, from yesterday at 9:14 PM, with 2 videos.');
    expect(expiredBody('pt-BR', '\u2063', at, now, 2)).toBe('Até lá, a página usa a última leitura de \u2063, de ontem às 21:14, com 2 vídeos.');
  });
  it('FA-9: readAt 0 means nothing was read from this file: no "from 1970-01-01"', () => {
    const text = expiredBody('en-US', '\u2063', 0, now, 0);
    expect(text).toBe('Until then, the page has no list from \u2063.');
    expect(text).not.toContain('1970');
  });
});

describe('toolbar badge (PO-9, D-06)', () => {
  let session: Record<string, any>;
  let badge: Record<number, string>;
  let colors: { bg?: string; fg?: string };
  beforeEach(() => {
    session = {};
    badge = {};
    colors = {};
    vi.stubGlobal('chrome', {
      action: {
        setBadgeText: async ({ tabId, text }: { tabId: number; text: string }) => { badge[tabId] = text; },
        setBadgeBackgroundColor: async ({ color }: { color: string }) => { colors.bg = color; },
        setBadgeTextColor: async ({ color }: { color: string }) => { colors.fg = color; },
      },
      storage: { session: { get: async (k: string) => ({ [k]: session[k] }), set: async (o: Record<string, unknown>) => { Object.assign(session, o); } } },
    });
  });

  it('PO-9: text "" for 0 or when off, "4" for 4; lime on ink', async () => {
    await onCount(1, 4, 9, true);
    await onCount(2, 0, 9, true);
    await onCount(3, 4, 9, false);
    expect(badge).toEqual({ 1: '4', 2: '', 3: '' });
    expect(colors).toEqual({ bg: '#C8F04A', fg: '#15180E' });
  });

  it('stores counts per tab, also when several tabs report at once, and deletes one when its tab closes', async () => {
    await Promise.all([onCount(1, 4, 9, true), onCount(2, 1, 5, true), onCount(3, 0, 2, true)]);
    expect(session.counts).toEqual({ 1: { seen: 4, total: 9 }, 2: { seen: 1, total: 5 }, 3: { seen: 0, total: 2 } });
    await onTabRemoved(2);
    expect(session.counts).toEqual({ 1: { seen: 4, total: 9 }, 3: { seen: 0, total: 2 } });
  });

  it('turning marking off clears every tab badge, turning it on restores them (PO-9)', async () => {
    await onCount(1, 4, 9, true);
    await onCount(2, 2, 3, true);
    await refreshBadges(false);
    expect(badge).toEqual({ 1: '', 2: '' });
    await refreshBadges(true);
    expect(badge).toEqual({ 1: '4', 2: '2' });
  });

  it('a tab that no longer exists does not stop the refresh', async () => {
    await onCount(1, 4, 9, true);
    await onCount(2, 2, 3, true);
    const set = chrome.action.setBadgeText as unknown as (o: { tabId: number; text: string }) => Promise<void>;
    vi.spyOn(chrome.action, 'setBadgeText').mockImplementation((async (o: { tabId: number; text: string }) => {
      if (o.tabId === 1) throw new Error('No tab with id: 1');
      return set(o);
    }) as never);
    await refreshBadges(true);
    expect(badge[2]).toBe('2');
  });
});

describe('popup.html (PO-2, PO-3, §8.3, SP-6)', () => {
  const html = readFileSync('src/popup/popup.html', 'utf8').replace(/<link[^>]*>/g, ''); // happy-dom would try to load the stylesheets
  const doc = new DOMParser().parseFromString(html, 'text/html');

  it('the switch is a real button with role=switch and aria-checked', () => {
    const sw = doc.querySelector('button[role="switch"]');
    expect(sw).not.toBeNull();
    expect(sw!.hasAttribute('aria-checked')).toBe(true);
    expect(sw!.getAttribute('aria-label') ?? sw!.getAttribute('data-i18n-label')).toBeTruthy();
  });

  it('the mode control is a labelled radio group: dim, badge, hide', () => {
    const group = doc.querySelector('[role="radiogroup"]');
    expect(group).not.toBeNull();
    expect(doc.getElementById(group!.getAttribute('aria-labelledby')!)).not.toBeNull();
    const radios = [...group!.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((r) => r.value)).toEqual(['dim', 'badge', 'hide']);
    for (const r of radios) expect(r.closest('label')?.querySelector('[data-i18n]'), r.value).not.toBeNull(); // the label carries the text
  });

  it('every data-i18n key is in the dictionary (LG-5)', () => {
    const keys = [...doc.querySelectorAll<HTMLElement>('[data-i18n],[data-i18n-label]')].flatMap((e) => [e.dataset.i18n, e.dataset.i18nLabel].filter(Boolean) as string[]);
    expect(keys.length).toBeGreaterThan(10);
    for (const k of keys) expect(en, k).toHaveProperty(k);
  });

  it('every button has a name and every view is declared', () => {
    for (const b of doc.querySelectorAll('button')) expect(b.dataset.i18n ?? b.dataset.i18nLabel, b.id).toBeTruthy();
    const views = new Set([...doc.querySelectorAll<HTMLElement>('[data-views]')].flatMap((e) => e.dataset.views!.split(' ')));
    expect([...views].sort()).toEqual(['connected', 'expired', 'first-use', 'not-youtube', 'off']);
  });
});
