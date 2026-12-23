// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findCards, readCard } from '../src/content/cards';
import { renderBadge } from '../src/content/badge';
import { start, stop, teardown } from '../src/content/index';
import { createMarker, type PageCtx } from '../src/content/marks';
import { pageCss } from '../src/content/styles';
import { buildIndex } from '../src/core/match';
import { parseList } from '../src/core/parse';
import { DEFAULTS } from '../src/core/settings';
import type { Settings } from '../src/core/types';

type Listener = (c: Record<string, unknown>, area: string) => void;
type Loaded = { el: Element; info: NonNullable<ReturnType<typeof readCard>> };
let store: Record<string, unknown>;
let listeners: Listener[];
let fake: { runtime: { id?: string; sendMessage: ReturnType<typeof vi.fn>; getURL: (p: string) => string }; storage: any };

const fixture = (name: string) => readFileSync(`fixtures/youtube/${name}.html`, 'utf8');
const wait = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const list = (ids: string[]) => ids.map((id) => `- [x] [Title ${id}](https://youtu.be/${id})`).join('\n');
const html = document.documentElement;
const marked = () => [...document.querySelectorAll('[data-wm]')];
const badges = () => [...document.querySelectorAll('watchmark-badge')] as HTMLElement[];
const counts = () => fake.runtime.sendMessage.mock.calls.map((c) => c[0]).filter((m) => m.type === 'count');
const emitState = () => listeners.forEach((l) => l({ settings: {} }, 'local'));
const idOf = (card: Element) => readCard(card)!.id;
const links = (el: Element) => el.querySelectorAll('a[href^="/watch?"]');
const moveTo = (el: Element, id: string) => links(el).forEach((l) => l.setAttribute('href', `/watch?v=${id}`));
const noMarks = () => document.querySelectorAll('[data-wm], [data-wm-mode], #watchmark-style, watchmark-badge').length === 0;
const initialAttrs = html.getAttributeNames();

// Loads a capture and returns its cards that read, Shorts left out (their place is off by default).
function load(page = 'home', path = '/'): Loaded[] {
  history.pushState({}, '', path);
  document.body.innerHTML = fixture(page);
  return findCards(document.body).map((el) => ({ el, info: readCard(el) })).filter((c) => c.info !== null && !c.info.shorts) as Loaded[];
}
async function boot(o: { ids?: string[]; patch?: Partial<Settings> } = {}) {
  store.settings = { ...DEFAULTS, source: 'text', text: list(o.ids ?? []), ...o.patch };
  await start();
  await wait();
}

beforeEach(() => {
  store = {};
  listeners = [];
  fake = {
    runtime: { id: 'test-id', sendMessage: vi.fn(async () => undefined), getURL: (p: string) => `chrome-extension://test-id/${p}` },
    storage: {
      local: { get: vi.fn(async (keys: string[]) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]]))) },
      onChanged: {
        addListener: (l: Listener) => listeners.push(l),
        removeListener: (l: Listener) => { listeners = listeners.filter((x) => x !== l); },
      },
    },
  };
  vi.stubGlobal('chrome', fake);
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('the three modes (§4.1, PG-1 to PG-4)', () => {
  it('dim: a seen card gets data-wm=seen, one badge "Seen", html data-wm-mode=dim and --wm-dim 0.38', async () => {
    const [c] = load();
    await boot({ ids: [c.info.id] });
    expect(marked()).toEqual([c.el]);
    expect(c.el.getAttribute('data-wm')).toBe('seen');
    expect(badges().length).toBe(1);
    expect(c.el.contains(badges()[0])).toBe(true);
    expect(badges()[0].shadowRoot!.querySelector('.label')!.textContent).toBe('Seen');
    expect(html.getAttribute('data-wm-mode')).toBe('dim');
    expect(html.style.getPropertyValue('--wm-dim')).toBe('0.38');
    expect(document.getElementById('watchmark-style')).not.toBeNull();
  });

  it('badge mode: badge shown, html data-wm-mode=badge', async () => {
    const [c] = load();
    await boot({ ids: [c.info.id], patch: { mode: 'badge' } });
    expect(html.getAttribute('data-wm-mode')).toBe('badge');
    expect(marked().length).toBe(1);
    expect(badges().length).toBe(1);
  });

  it('hide: data-wm-mode=hide; the card stays in the DOM (PG-2), has no badge and still counts', async () => {
    const [c] = load();
    await boot({ ids: [c.info.id], patch: { mode: 'hide' } });
    expect(html.getAttribute('data-wm-mode')).toBe('hide');
    expect(marked()).toEqual([c.el]);
    expect(c.el.isConnected).toBe(true);
    expect(badges().length).toBe(0);
    expect(counts().at(-1)).toMatchObject({ type: 'count', seen: 1 });
  });

  it('PG-3/SP-3: the badge host has pointer-events none and its content is in a shadow root', async () => {
    const [c] = load();
    await boot({ ids: [c.info.id] });
    const host = badges()[0];
    expect(host.style.pointerEvents).toBe('none');
    expect(host.shadowRoot).not.toBeNull();
    expect(host.children.length).toBe(0);
    expect(host.textContent).toBe('');
  });

  it('SP-2: the badge text is text, never markup', async () => {
    const [c] = load();
    await boot({ ids: [c.info.id], patch: { badgeText: '<img src=x onerror=alert(1)>' } });
    const root = badges()[0].shadowRoot!;
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('.label')!.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('the sidebar cards (compact) get the small badge (§8.2)', async () => {
    const side = load('watch', '/watch').find((c) => c.info.compact && !c.info.members)!;
    await boot({ ids: [side.info.id] });
    expect(badges().length).toBe(1);
    expect(badges()[0].shadowRoot!.querySelector('.badge')!.hasAttribute('data-small')).toBe(true);
    const home = load('home', '/').find((c) => !c.info.compact)!;
    await boot({ ids: [home.info.id] });
    expect(badges()[0].shadowRoot!.querySelector('.badge')!.hasAttribute('data-small')).toBe(false);
  });
});

describe('a language change on the page (LG-3, LG-6, D-37)', () => {
  const switchTo = async (language: string, extra: Partial<Settings> = {}) => {
    store.settings = { ...(store.settings as object), language, ...extra };
    emitState();
    await wait();
  };

  it('LG-3: every badge is rebuilt in the new language and carries lang; the default text follows', async () => {
    const cards = load().slice(0, 3);
    await boot({ ids: cards.map((c) => c.info.id) });
    expect(badges().length).toBe(3);
    expect(badges().every((b) => b.shadowRoot!.querySelector('.label')!.textContent === 'Seen' && b.lang === 'en-US')).toBe(true);
    await switchTo('pt-BR');
    expect(badges().length).toBe(3);
    expect(badges().every((b) => b.shadowRoot!.querySelector('.label')!.textContent === 'Já vi' && b.lang === 'pt-BR')).toBe(true);
  });

  it('LG-6: a badge text the owner typed stays, in either language', async () => {
    const [c] = load();
    await boot({ ids: [c.info.id], patch: { badgeText: 'Assistido' } });
    await switchTo('pt-BR');
    expect(badges()[0].shadowRoot!.querySelector('.label')!.textContent).toBe('Assistido');
    expect(badges()[0].lang).toBe('pt-BR');
  });
});

describe('renderBadge (SA-3 to SA-5, §8.2)', () => {
  const host = () => document.createElement('watchmark-badge');
  it('shows the check icon and the text, in the colour and corner of the settings', () => {
    const h = host();
    renderBadge(h, { ...DEFAULTS, badgeColor: '#FF9A3D', badgeCorner: 'br', badgeText: 'Visto' }, false);
    const root = h.shadowRoot!;
    expect(root.querySelector('svg')).not.toBeNull();
    expect(root.querySelector('.label')!.textContent).toBe('Visto');
    expect(root.querySelector<HTMLElement>('.badge')!.style.getPropertyValue('--bg')).toBe('#FF9A3D');
    expect(root.querySelector('style')!.textContent).toContain('#15180E');
    expect(h.style.bottom).toBe('12px');
    expect(h.style.right).toBe('12px');
    expect(h.style.pointerEvents).toBe('none');
    expect(root.querySelector('.badge')!.hasAttribute('data-small')).toBe(false);
  });
  it('SA-3: an empty text shows only the icon, named "Seen"', () => {
    const h = host();
    renderBadge(h, { ...DEFAULTS, badgeText: '' }, true);
    const root = h.shadowRoot!;
    expect(root.querySelector('.label')).toBeNull();
    expect(root.querySelector('svg')).not.toBeNull();
    expect(root.querySelector('[aria-label]')!.getAttribute('aria-label')).toBe('Seen');
    expect(root.querySelector('.badge')!.hasAttribute('data-small')).toBe(true);
  });
  it('is idempotent: a second call replaces the first', () => {
    const h = host();
    renderBadge(h, { ...DEFAULTS, badgeCorner: 'br' }, false);
    renderBadge(h, { ...DEFAULTS, badgeText: 'B' }, false);
    expect(h.shadowRoot!.querySelectorAll('.label').length).toBe(1);
    expect(h.shadowRoot!.querySelector('.label')!.textContent).toBe('B');
    expect(h.style.bottom).toBe('auto'); // the corner of the first call is gone
    expect(h.style.right).toBe('auto');
    expect(h.style.top).toBe('12px');
    expect(h.style.left).toBe('12px');
  });
});

describe('pageCss (PG-1, PG-2, PG-4, D-14)', () => {
  beforeEach(() => vi.stubGlobal('chrome', fake));
  it('dim: the image only, with the variable; the badge and the progress bar are not touched', () => {
    const css = pageCss();
    expect(css).toMatch(/html\[data-wm-mode="dim"\] \[data-wm="seen"\] :is\(yt-thumbnail-view-model img[^)]*\) \{[^}]*grayscale\(1\)[^}]*var\(--wm-dim\)/);
    expect(css).not.toContain('progress');
  });
  it('hide: display none on the card', () => {
    expect(pageCss()).toMatch(/html\[data-wm-mode="hide"\] \[data-wm="seen"\] \{ display: none !important/);
  });
  it('the dimmed title has a light and a dark colour (§11)', () => {
    expect(pageCss()).toContain('#5C6150');
    expect(pageCss()).toMatch(/html\[data-wm-mode="dim"\]\[dark\]/);
  });
  it('every rule is gated by data-wm-mode, and fonts load from the extension only', () => {
    const css = pageCss();
    expect(css.match(/@font-face/g)!.length).toBe(3);
    expect(css).toContain('chrome-extension://test-id/fonts/schibsted-grotesk-latin-wght-normal.woff2');
    expect(css).not.toMatch(/https?:/);
    const rules = css.replace(/@font-face\s*\{[^}]*\}/g, '').split('}').map((r) => r.trim()).filter(Boolean);
    for (const r of rules) expect(r, r).toMatch(/data-wm-mode/);
  });
});

describe('the marker (YT-2)', () => {
  const ctxFor = (text: string, over: Partial<PageCtx> = {}, settings: Partial<Settings> = {}): PageCtx => ({
    index: buildIndex(parseList(text), 'checked', ''), settings: { ...DEFAULTS, ...settings }, pathname: '/', version: 1, ...over,
  });
  const lockup = (id: string, title: string) =>
    `<yt-lockup-view-model><a href="/watch?v=${id}"></a><yt-thumbnail-view-model></yt-thumbnail-view-model><yt-lockup-metadata-view-model><h3 title="${title}">${title}</h3></yt-lockup-metadata-view-model></yt-lockup-view-model>`;
  const one = (id: string, title: string) => { document.body.innerHTML = lockup(id, title); return document.body.firstElementChild!; };
  const A = 'aaaaaaaaaaa';
  const LIST_A = `- [x] [A](https://youtu.be/${A})`;

  it('the same card shows another video: the old mark is gone before the new one is decided', () => {
    const m = createMarker(document);
    const card = one(A, 'A');
    expect(m.evaluate(card, ctxFor(LIST_A))).toEqual({ id: A, seen: true });
    card.querySelector('a')!.setAttribute('href', '/watch?v=bbbbbbbbbbb');
    card.querySelector('h3')!.setAttribute('title', 'B'); // the title A would still match the list by title
    expect(m.evaluate(card, ctxFor(LIST_A))).toEqual({ id: 'bbbbbbbbbbb', seen: false });
    expect(card.hasAttribute('data-wm')).toBe(false);
    expect(card.querySelectorAll('watchmark-badge').length).toBe(0);
  });

  it('an unchanged card is not touched again (same badge node)', () => {
    const m = createMarker(document);
    const ctx = ctxFor(LIST_A);
    const card = one(A, 'A');
    m.evaluate(card, ctx);
    const badge = card.querySelector('watchmark-badge');
    expect(badge).not.toBeNull();
    m.evaluate(card, ctx);
    expect(card.querySelector('watchmark-badge')).toBe(badge);
  });

  it('a stray badge or mark that came in with a moved subtree is removed from an unseen card', () => {
    const m = createMarker(document);
    const ctx = ctxFor(LIST_A);
    const card = one(A, 'A');
    expect(m.evaluate(card, ctxFor('', { version: 1 }))).toEqual({ id: A, seen: false });
    const stray = document.createElement('watchmark-badge');
    card.querySelector('yt-thumbnail-view-model')!.append(stray);
    expect(m.evaluate(card, ctxFor('', { version: 1 }))).toEqual({ id: A, seen: false }); // same key: the cache must not hide it
    expect(card.querySelector('watchmark-badge')).toBeNull();
    const inner = document.createElement('div');
    inner.setAttribute('data-wm', 'seen');
    card.append(inner);
    m.evaluate(card, ctxFor('', { version: 1 }));
    expect(card.querySelector('[data-wm]')).toBeNull();
    // and a seen card with two badges gets one
    m.evaluate(card, ctx);
    card.querySelector('yt-thumbnail-view-model')!.append(document.createElement('watchmark-badge'));
    m.evaluate(card, ctx);
    expect(card.querySelectorAll('watchmark-badge').length).toBe(1);
  });

  it('a mark that YouTube wiped (the thumbnail was re-rendered) is put back', () => {
    const m = createMarker(document);
    const ctx = ctxFor(LIST_A);
    const card = one(A, 'A');
    m.evaluate(card, ctx);
    card.querySelector('watchmark-badge')!.remove();
    m.evaluate(card, ctx);
    expect(card.querySelectorAll('watchmark-badge').length).toBe(1);
  });

  it('a new version (settings changed) re-decides the card', () => {
    const m = createMarker(document);
    const card = one(A, 'A');
    expect(m.evaluate(card, ctxFor('', { version: 1 }))?.seen).toBe(false);
    expect(m.evaluate(card, ctxFor(LIST_A, { version: 2 }))?.seen).toBe(true);
    expect(card.getAttribute('data-wm')).toBe('seen');
    expect(m.evaluate(card, ctxFor('', { version: 3 }))?.seen).toBe(false);
    expect(card.hasAttribute('data-wm')).toBe(false);
  });

  it('places (ruling 1): a card in a disabled place is cleared and gives null; it is marked again once the page allows it', () => {
    const m = createMarker(document);
    const places = { ...DEFAULTS.places, search: false };
    const card = one(A, 'A');
    expect(m.evaluate(card, ctxFor(LIST_A, { pathname: '/' }, { places }))?.seen).toBe(true);
    expect(m.evaluate(card, ctxFor(LIST_A, { pathname: '/results' }, { places }))).toBeNull();
    expect(card.hasAttribute('data-wm')).toBe(false);
    expect(card.querySelector('watchmark-badge')).toBeNull();
    expect(m.evaluate(card, ctxFor(LIST_A, { pathname: '/' }, { places }))?.seen).toBe(true);
    expect(card.getAttribute('data-wm')).toBe('seen');
  });

  it('a card that does not read (the link is gone) is cleared and gives null', () => {
    const m = createMarker(document);
    const ctx = ctxFor(LIST_A);
    const card = one(A, 'A');
    m.evaluate(card, ctx);
    card.querySelector('a')!.removeAttribute('href');
    expect(m.evaluate(card, ctx)).toBeNull();
    expect(card.hasAttribute('data-wm')).toBe(false);
    expect(card.querySelector('watchmark-badge')).toBeNull();
  });

  it('clearAll removes every mark and forgets the cache', () => {
    const m = createMarker(document);
    const ctx = ctxFor(LIST_A);
    const card = one(A, 'A');
    m.evaluate(card, ctx);
    m.clearAll();
    expect(document.querySelectorAll('[data-wm], watchmark-badge').length).toBe(0);
    m.evaluate(card, ctx);
    expect(card.getAttribute('data-wm')).toBe('seen');
  });
});

describe('the page (YT-1 to YT-3, YT-6, AC-9, AC-10, PG-5, PG-6, SP-5)', () => {
  it('hello is sent once at the start (Task 9)', async () => {
    const [c] = load();
    await boot({ ids: [c.info.id] });
    expect(fake.runtime.sendMessage.mock.calls.filter((x) => x[0].type === 'hello').length).toBe(1);
  });

  it('a sendMessage that rejects is swallowed', async () => {
    fake.runtime.sendMessage.mockRejectedValue(new Error('no receiver'));
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const [c] = load();
    await boot({ ids: [c.info.id] });
    await wait();
    process.off('unhandledRejection', unhandled);
    expect(marked().length).toBe(1);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('AC-9: href changes to another video → old mark gone', async () => {
    const [a, b] = load();
    await boot({ ids: [a.info.id] });
    expect(a.el.hasAttribute('data-wm')).toBe(true);
    moveTo(a.el, b.info.id);
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(a.el.querySelector('watchmark-badge')).toBeNull();
    expect(marked().length).toBe(0);
  });

  it('AC-9: ... and the new video is evaluated (marked when it is on the list)', async () => {
    const [a, b] = load();
    await boot({ ids: [b.info.id] });
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    moveTo(a.el, b.info.id);
    await wait();
    expect(a.el.getAttribute('data-wm')).toBe('seen');
  });

  it('AC-9 (Review Focus 1): href changes, then the title changes in a later mutation → the mark matches the final card', async () => {
    const [a, b] = load();
    // Card A is on the list by link. Card B's title is on the list under an ID that is not on the page.
    await boot({ ids: [], patch: { text: `- [x] [${a.info.title}](https://youtu.be/${a.info.id})\n- [x] [${b.info.title}](https://youtu.be/zzzzzzzzzzz)` } });
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    // 1. YouTube moves the link first, to an ID that is not on the list: no longer seen.
    moveTo(a.el, 'qqqqqqqqqqq');
    const t = a.el.querySelector('yt-lockup-metadata-view-model h3')!;
    t.setAttribute('title', 'Something else entirely');
    t.textContent = 'Something else entirely';
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    // 2. Later the title moves to the video that is on the list by title: seen again, for the right reason.
    t.setAttribute('title', b.info.title);
    t.textContent = b.info.title;
    await wait();
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    // 3. And once more to a title that is not listed: the mark goes, with its badge.
    t.setAttribute('title', 'Another one');
    t.textContent = 'Another one';
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(a.el.querySelector('watchmark-badge')).toBeNull();
  });

  it('AC-9: the href moves first and the title moves in a later frame → the final state wins', async () => {
    const [a, b] = load();
    await boot({ ids: [], patch: { text: `- [x] [${b.info.title}](https://youtu.be/zzzzzzzzzzz)` } });
    moveTo(a.el, 'qqqqqqqqqqq'); // still A's title: not on the list
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    const t = a.el.querySelector('yt-lockup-metadata-view-model h3')!;
    t.setAttribute('title', b.info.title);
    t.textContent = b.info.title;
    await wait();
    expect(readCard(a.el)).toMatchObject({ id: 'qqqqqqqqqqq', title: b.info.title });
    expect(a.el.getAttribute('data-wm')).toBe('seen');
  });

  it('YT-2: the title changes with the href unchanged → re-evaluated (text, then attribute only)', async () => {
    const [a, b] = load();
    await boot({ ids: [], patch: { text: `- [x] [${b.info.title}](https://youtu.be/zzzzzzzzzzz)` } });
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    const t = a.el.querySelector('yt-lockup-metadata-view-model h3')!;
    t.setAttribute('title', b.info.title);
    t.textContent = b.info.title;
    await wait();
    expect(readCard(a.el)!.id).toBe(a.info.id);
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    t.setAttribute('title', a.info.title); // the attribute alone
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
  });

  it('ruling 2: a change deep inside the inner lockup is evaluated on the outermost card only', async () => {
    const [a] = load();
    expect(a.el.localName).toBe('ytd-rich-item-renderer');
    await boot({ ids: [a.info.id] });
    const inner = a.el.querySelector('yt-lockup-view-model')!;
    moveTo(inner, 'qqqqqqqqqqq');
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(badges().length).toBe(0);
    moveTo(inner, a.info.id);
    await wait();
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    expect(inner.hasAttribute('data-wm')).toBe(false);
    expect(marked()).toEqual([a.el]);
    expect(badges().length).toBe(1);
  });

  it('YT-1: a card added later is evaluated', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id] });
    const copy = a.el.cloneNode(true) as Element;
    copy.removeAttribute('data-wm');
    copy.querySelectorAll('watchmark-badge').forEach((b) => b.remove());
    document.body.append(copy);
    await wait();
    expect(copy.getAttribute('data-wm')).toBe('seen');
    expect(copy.querySelectorAll('watchmark-badge').length).toBe(1);
  });

  it('YT-3 and ruling 1: yt-navigate-finish runs a full pass; the same card goes from a disabled place to an enabled one', async () => {
    const [a] = load('home', '/results');
    await boot({ ids: [a.info.id], patch: { places: { ...DEFAULTS.places, search: false } } });
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    history.pushState({}, '', '/');
    document.dispatchEvent(new Event('yt-navigate-finish'));
    expect(a.el.getAttribute('data-wm')).toBe('seen'); // synchronous: no frame to wait for
    history.pushState({}, '', '/results');
    document.dispatchEvent(new Event('yt-navigate-finish'));
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(a.el.querySelector('watchmark-badge')).toBeNull();
  });

  it('places: a card on a disabled place is not marked', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id], patch: { places: { ...DEFAULTS.places, home: false } } });
    expect(marked().length).toBe(0);
    expect(badges().length).toBe(0);
  });

  it('YT-6: inserting our own badge schedules no extra pass', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id] });
    expect(badges().length).toBe(1);
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame');
    a.el.append(document.createElement('watchmark-badge'));
    a.el.querySelector('watchmark-badge')!.remove();
    await wait();
    expect(raf).not.toHaveBeenCalled();
  });

  it('control for YT-6: a foreign change does schedule a pass', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id] });
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame');
    moveTo(a.el, 'qqqqqqqqqqq');
    await wait();
    expect(raf).toHaveBeenCalled();
  });

  it('PG-5: a settings change in storage re-marks without reload', async () => {
    const [a, b] = load();
    await boot({ ids: [a.info.id] });
    expect(marked()).toEqual([a.el]);
    store.settings = { ...DEFAULTS, source: 'text', text: list([b.info.id]), mode: 'hide', dimStrength: 80 };
    emitState();
    await wait();
    expect(marked()).toEqual([b.el]);
    expect(html.getAttribute('data-wm-mode')).toBe('hide');
    expect(html.style.getPropertyValue('--wm-dim')).toBe('0.2');
    expect(badges().length).toBe(0);
  });

  it('PG-5: an override in storage marks a card', async () => {
    const [a] = load();
    await boot({ ids: [] });
    expect(marked().length).toBe(0);
    store.overrides = { [a.info.id]: true };
    emitState();
    await wait();
    expect(marked()).toEqual([a.el]);
  });

  it('AC-10/PG-6: enabled false restores the page: no data-wm, no watchmark-* nodes, no style, no html attributes', async () => {
    const [a, b] = load();
    await boot({ ids: [a.info.id] });
    expect(marked().length).toBe(1);
    store.settings = { ...DEFAULTS, source: 'text', text: list([a.info.id]), enabled: false };
    emitState();
    await wait();
    expect(noMarks()).toBe(true);
    expect([...document.querySelectorAll('*')].filter((e) => e.localName.startsWith('watchmark-')).length).toBe(0);
    expect(html.getAttributeNames()).toEqual(initialAttrs);
    // Disabled: a new mutation does nothing.
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame');
    moveTo(b.el, a.info.id);
    await wait();
    expect(raf).not.toHaveBeenCalled();
    expect(marked().length).toBe(0);
  });

  it('turning marking on again brings the marks back, and the page is watched again', async () => {
    const [a, b] = load();
    await boot({ ids: [a.info.id] });
    store.settings = { ...DEFAULTS, source: 'text', text: list([a.info.id]), enabled: false };
    emitState();
    await wait();
    expect(marked().length).toBe(0);
    store.settings = { ...DEFAULTS, source: 'text', text: list([a.info.id]) };
    emitState();
    await wait();
    expect(marked()).toEqual([a.el]);
    expect(html.getAttribute('data-wm-mode')).toBe('dim');
    moveTo(b.el, a.info.id);
    await wait();
    expect(marked().length).toBe(2);
  });

  it('teardown() on its own restores the page', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id] });
    teardown();
    expect(noMarks()).toBe(true);
    expect(html.getAttributeNames()).toEqual(initialAttrs);
  });

  it('SP-5: with runtime.id gone, the next mutation tears down and throws nothing', async () => {
    const [a, b] = load();
    await boot({ ids: [a.info.id] });
    expect(marked().length).toBe(1);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sends = fake.runtime.sendMessage.mock.calls.length;
    const gets = fake.storage.local.get.mock.calls.length;
    fake.runtime.id = undefined; // what Chrome does to an orphaned script
    fake.runtime.sendMessage.mockImplementation(() => { throw new Error('Extension context invalidated.'); });
    moveTo(b.el, 'qqqqqqqqqqq');
    await wait();
    expect(noMarks()).toBe(true);
    expect(html.getAttributeNames()).toEqual(initialAttrs);
    expect(err).not.toHaveBeenCalled();
    expect(fake.runtime.sendMessage.mock.calls.length).toBe(sends); // no further chrome calls
    // a navigation after that is ignored too (a storage event cannot arrive: a dead runtime fires none)
    document.dispatchEvent(new Event('yt-navigate-finish'));
    await wait();
    expect(fake.storage.local.get.mock.calls.length).toBe(gets);
    expect(marked().length).toBe(0);
  });

  it('SP-5: a navigation after the extension went away tears down without a chrome call', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id] });
    const gets = fake.storage.local.get.mock.calls.length;
    const sends = fake.runtime.sendMessage.mock.calls.length;
    fake.runtime.id = undefined;
    const off = vi.spyOn(document, 'removeEventListener');
    document.dispatchEvent(new Event('yt-navigate-finish'));
    await wait();
    expect(noMarks()).toBe(true);
    expect(fake.storage.local.get.mock.calls.length).toBe(gets);
    expect(fake.runtime.sendMessage.mock.calls.length).toBe(sends);
    expect(off).toHaveBeenCalledWith('yt-navigate-finish', expect.any(Function)); // the same local cleanup as stop()
    expect(listeners.length).toBe(1); // storage.onChanged is left alone: no chrome call, and a dead runtime fires no events
  });

  it('a new script over leftovers of an old one (extension reloaded) clears them first', async () => {
    const [a, b] = load();
    b.el.setAttribute('data-wm', 'seen');
    b.el.append(document.createElement('watchmark-badge'));
    await boot({ ids: [a.info.id] });
    expect(marked()).toEqual([a.el]);
    expect(badges().length).toBe(1);
  });
});

describe('counts (D-06, ruling 3)', () => {
  it('counts unique seen IDs out of unique evaluated IDs, and sends only when they change', async () => {
    const cards = load();
    await boot({ ids: [cards[0].info.id, cards[1].info.id] });
    expect(counts().length).toBe(1);
    expect(counts()[0]).toEqual({ type: 'count', seen: 2, total: new Set(cards.map((c) => c.info.id)).size });
    // A pass that changes nothing sends nothing.
    document.dispatchEvent(new Event('yt-navigate-finish'));
    cards[0].el.querySelector('yt-lockup-metadata-view-model h3')!.setAttribute('title', cards[0].info.title);
    await wait();
    expect(counts().length).toBe(1);
    // A change that does is sent.
    moveTo(cards[1].el, 'qqqqqqqqqqq');
    await wait();
    expect(counts().length).toBe(2);
    expect(counts()[1]).toMatchObject({ seen: 1 });
  });

  it('a card shown twice counts once', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id] });
    const before = counts().at(-1);
    document.body.append(a.el.cloneNode(true));
    await wait();
    expect(counts().at(-1)).toEqual(before);
    expect(counts().length).toBe(1);
  });

  it('a card inside a [hidden] element (an earlier page) is not counted, but is still marked', async () => {
    const cards = load();
    const [a, b] = cards;
    const total = new Set(cards.map((c) => c.info.id)).size; // every card of the capture, the hidden one included
    const stale = document.createElement('div');
    stale.hidden = true;
    document.body.append(stale);
    stale.append(b.el);
    await boot({ ids: [a.info.id, b.info.id] });
    expect(b.el.getAttribute('data-wm')).toBe('seen'); // marking covers it
    expect(counts().at(-1)).toEqual({ type: 'count', seen: 1, total: total - 1 });
  });
});
