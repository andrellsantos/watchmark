// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureButton, removeButton } from '../src/content/button';
import { findCards, readCard } from '../src/content/cards';
import { start, stop, teardown } from '../src/content/index';
import { MENU } from '../src/content/selectors';
import { pageCss } from '../src/content/styles';
import { DEFAULTS } from '../src/core/settings';
import type { Settings } from '../src/core/types';
import { getMessage } from './fake-i18n';

type Listener = (c: Record<string, unknown>, area: string) => void;
type Loaded = { el: Element; info: NonNullable<ReturnType<typeof readCard>> };
type Reply = unknown;
let store: Record<string, unknown>;
let listeners: Listener[];
let send: ReturnType<typeof vi.fn>;

const fixture = (name: string) => readFileSync(`fixtures/youtube/${name}.html`, 'utf8');
const wait = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const list = (ids: string[]) => ids.map((id) => `- [x] [Title ${id}](https://youtu.be/${id})`).join('\n');
const hosts = (el: ParentNode = document) => [...el.querySelectorAll('watchmark-button')] as HTMLElement[];
const inner = (host: Element) => host.shadowRoot!.querySelector('button')!;
const toast = () => (document.querySelector('watchmark-toast')?.shadowRoot?.querySelector('[role="status"]') ?? null) as HTMLElement | null;
const calls = (type: string) => send.mock.calls.map((c) => c[0]).filter((m) => m.type === type);
const links = (el: Element) => el.querySelectorAll('a[href^="/watch?"]');
const moveTo = (el: Element, id: string) => links(el).forEach((l) => l.setAttribute('href', `/watch?v=${id}`));
const ours = () => document.querySelectorAll('[data-wm], [data-wm-mode], #watchmark-style, [data-wm] watchmark-badge, watchmark-badge, watchmark-button, watchmark-toast').length;

function load(page = 'home', path = '/'): Loaded[] {
  history.pushState({}, '', path);
  document.body.innerHTML = fixture(page);
  return findCards(document.body).map((el) => ({ el, info: readCard(el) })).filter((c) => c.info !== null && !c.info.shorts) as Loaded[];
}
async function boot(o: { ids?: string[]; patch?: Partial<Settings>; cache?: unknown } = {}) {
  store.settings = { ...DEFAULTS, source: 'text', text: list(o.ids ?? []), ...o.patch };
  if (o.cache) store.cache = o.cache;
  await start();
  await wait();
}
const ok = (message = 'toastAdded', subs = ['seen-videos.md']) => ({ ok: true, message, subs, undo: { where: 'file', patches: [] } });
const reply = (fn: (m: any) => Reply) => send.mockImplementation(async (m: any) => fn(m));

beforeEach(() => {
  store = {};
  listeners = [];
  send = vi.fn(async () => undefined);
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-id', sendMessage: send, getURL: (p: string) => `chrome-extension://test-id/${p}` },
    storage: {
      local: { get: vi.fn(async (keys: string[]) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]]))) },
      onChanged: { addListener: (l: Listener) => listeners.push(l), removeListener: (l: Listener) => { listeners = listeners.filter((x) => x !== l); } },
    },
    i18n: { getMessage },
  });
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('the button on its own (BT-1 to BT-4)', () => {
  it('BT-2: a real <button type=button> with aria-pressed and the right label, in both states', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {});
    const b = inner(hosts()[0]);
    expect(b.localName).toBe('button');
    expect(b.getAttribute('type')).toBe('button');
    expect(b.getAttribute('aria-pressed')).toBe('false');
    expect(b.getAttribute('aria-label')).toBe('Mark as seen');
    ensureButton(c.el, c.info, true, () => {});
    expect(hosts().length).toBe(1); // updated, not added
    expect(b.getAttribute('aria-pressed')).toBe('true');
    expect(b.getAttribute('aria-label')).toBe('Remove from seen list');
  });

  it('BT-1: 44 x 44 px on a normal card, 32 px over the thumbnail on a compact one', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {});
    const css = hosts()[0].shadowRoot!.querySelector('style')!.textContent!;
    expect(css).toMatch(/\.btn \{[^}]*width: 44px; height: 44px/);
    expect(css).toMatch(/:host\(\[data-compact\]\) \.btn \{[^}]*width: 32px; height: 32px/);
    expect(hosts()[0].hasAttribute('data-compact')).toBe(false);
  });

  it('BT-3: a click does not reach listeners on the card or the link, and is default-prevented; only click toggles', () => {
    const [c] = load();
    const onToggle = vi.fn();
    ensureButton(c.el, c.info, false, onToggle);
    const reached = vi.fn();
    const link = c.el.querySelector('a[href^="/watch?"]')!;
    for (const type of ['click', 'mousedown', 'pointerdown', 'touchstart']) {
      c.el.addEventListener(type, reached);
      link.addEventListener(type, reached);
    }
    for (const type of ['mousedown', 'pointerdown', 'touchstart', 'click']) {
      const e = new Event(type, { bubbles: true, cancelable: true, composed: true });
      inner(hosts()[0]).dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    }
    expect(reached).not.toHaveBeenCalled();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('BT-4: on a normal card the button goes just before the menu container and never inside it', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {});
    const host = hosts()[0];
    const menu = c.el.querySelector(MENU)!;
    expect(menu).not.toBeNull();
    expect(host.contains(menu) || menu.contains(host)).toBe(false);
    expect(host.nextElementSibling!.contains(menu)).toBe(true);
    expect(host.parentElement!.contains(c.info.titleEl)).toBe(true); // in the row of the title
  });

  it('BT-4: with no menu it goes after the title block', () => {
    const [c] = load();
    c.el.querySelector(MENU)!.closest('.ytLockupMetadataViewModelMenuButton')!.remove();
    expect(c.el.querySelector(MENU)).toBeNull();
    ensureButton(c.el, c.info, false, () => {});
    expect(hosts()[0].previousElementSibling).toBe(c.info.titleEl!.parentElement);
  });

  it('BT-4: a compact card gets the button in its thumbnail, marked data-compact, once', () => {
    const side = load('watch', '/watch').find((c) => c.info.compact && c.info.thumb)!;
    ensureButton(side.el, side.info, false, () => {});
    ensureButton(side.el, side.info, true, () => {});
    expect(hosts(side.el).length).toBe(1);
    expect(hosts()[0].parentElement).toBe(side.info.thumb);
    expect(hosts()[0].hasAttribute('data-compact')).toBe(true);
    expect(pageCss()).toMatch(/html\[data-wm-mode\] watchmark-button\[data-compact\] \{ opacity: 0/);
    expect(pageCss()).toMatch(/:hover, :focus-within\) watchmark-button\[data-compact\] \{ opacity: 1/);
  });

  it('the dark theme sets the proposed colors (§11)', () => {
    const css = pageCss();
    expect(css).toMatch(/\[dark\] watchmark-button \{ --wm-border: #6E7657; --wm-check: #F4F7EA; --wm-bg: transparent/);
  });

  it('a cloned card carries a host with no shadow root: it is replaced, not reused', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {});
    const copy = c.el.cloneNode(true) as Element;
    document.body.append(copy);
    ensureButton(copy, readCard(copy)!, true, () => {});
    expect(hosts(copy).length).toBe(1);
    expect(inner(hosts(copy)[0]).getAttribute('aria-pressed')).toBe('true');
  });

  it('removeButton takes it away', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {});
    removeButton(c.el);
    expect(hosts().length).toBe(0);
  });
});

describe('the button on the page (BT-1, YT-2, TS-3, D-15)', () => {
  it('every recognized card gets one button, in its pressed state', async () => {
    const cards = load();
    await boot({ ids: [cards[0].info.id] });
    expect(hosts().length).toBe(cards.length);
    expect(inner(hosts(cards[0].el)[0]).getAttribute('aria-pressed')).toBe('true');
    expect(inner(hosts(cards[1].el)[0]).getAttribute('aria-pressed')).toBe('false');
  });

  it('no button when the source is a file, writing is on and no file is chosen (D-15), but one for every other state', async () => {
    load();
    await boot({ patch: { source: 'file' } });
    expect(hosts().length).toBe(0);
    store.cache = { text: '', name: 'a.md', readAt: 1, state: 'expired' };
    listeners.forEach((l) => l({ cache: {} }, 'local'));
    await wait();
    expect(hosts().length).toBeGreaterThan(0); // an error goes through the toast (TS-3)
    store.cache = { text: '', name: '', readAt: 0, state: 'none' };
    store.settings = { ...(store.settings as object), writeOnMark: false };
    listeners.forEach((l) => l({ settings: {} }, 'local'));
    await wait();
    expect(hosts().length).toBeGreaterThan(0); // writing off: local override
  });

  it('YT-2: a card reused for another video, then clicked, marks the NEW video', async () => {
    const [a, b] = load();
    await boot({});
    const host = hosts(a.el)[0];
    moveTo(a.el, b.info.id); // YouTube reuses the card; the observer has not run yet
    inner(host).click();
    await wait();
    const marks = calls('mark');
    expect(marks.length).toBe(1);
    expect(marks[0].video.id).toBe(b.info.id);
    expect(marks[0].video.id).not.toBe(a.info.id);
  });

  it('YT-2: a card that no longer reads as a video (its link is gone) does nothing', async () => {
    const [a] = load();
    await boot({});
    const host = hosts(a.el)[0];
    links(a.el).forEach((l) => l.removeAttribute('href'));
    inner(host).click();
    await wait();
    expect(calls('mark').length).toBe(0);
    expect(toast()).toBeNull();
  });

  it('the click direction follows what the card shows now: a seen video is unmarked', async () => {
    const [a] = load();
    await boot({ ids: [a.info.id] });
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(calls('mark')[0]).toMatchObject({ video: { id: a.info.id }, seen: false });
  });

  it('TS-3: the card flips at once, before the worker answers', async () => {
    const [a] = load();
    await boot({});
    let answer!: (r: Reply) => void;
    send.mockImplementation((m: any) => (m.type === 'mark' ? new Promise((r) => { answer = r; }) : Promise.resolve(undefined)));
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    expect(inner(hosts(a.el)[0]).getAttribute('aria-pressed')).toBe('true');
    answer(ok());
    await wait();
  });

  it('TS-3: ok:true shows "Added to {file}" with Undo, and the card stays marked once storage confirms', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? ok() : undefined));
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(toast()!.textContent).toContain('Added to seen-videos.md');
    expect(toast()!.querySelector('button')!.textContent).toBe('Undo');
    store.settings = { ...(store.settings as object), text: list([a.info.id]) }; // the storage change the worker causes
    listeners.forEach((l) => l({ settings: {} }, 'local'));
    await wait();
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    expect(inner(hosts(a.el)[0]).getAttribute('aria-pressed')).toBe('true');
  });

  it('TS-3: ok:false reverts the card and shows the error', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? { ok: false, message: 'errExpired', subs: ['seen-videos.md'] } : undefined));
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(inner(hosts(a.el)[0]).getAttribute('aria-pressed')).toBe('false');
    expect(toast()!.textContent).toBe('Chrome no longer allows access to seen-videos.md. Open Watchmark to allow it.');
    expect(toast()!.querySelector('button')).toBeNull();
  });

  it('a mark that gets no answer reverts the card and names the file (the worker was restarting)', async () => {
    const [a] = load();
    await boot({ patch: { source: 'url', url: 'https://example.com/a.md' }, cache: { text: '', name: 'a.md', readAt: 1, state: 'ok' } });
    send.mockImplementation(async (m: any) => { if (m.type === 'mark') throw new Error('Could not establish connection'); });
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(toast()!.textContent).toBe("Couldn't write to a.md.");
  });

  it('a mark that gets no answer with no file name shows the generic message', async () => {
    const [a] = load();
    await boot({ patch: { writeOnMark: false, source: 'file' }, cache: { text: '', name: '', readAt: 0, state: 'none' } });
    send.mockImplementation(async (m: any) => { if (m.type === 'mark') throw new Error('x'); });
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(toast()!.textContent).toBe("Couldn't save that change. Try again.");
  });

  it('Undo sends the token, and a successful undo (message "") hides the toast with no text', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? ok() : m.type === 'undo' ? { ok: true, message: '', subs: [], undo: { where: 'file', patches: [] } } : undefined));
    inner(hosts(a.el)[0]).click();
    await wait();
    toast()!.querySelector('button')!.click();
    await wait();
    expect(calls('undo')).toEqual([{ type: 'undo', undo: { where: 'file', patches: [] } }]);
    expect(toast()).toBeNull();
  });

  it('a failed undo shows its error, and so does one that gets no answer', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? ok() : m.type === 'undo' ? { ok: false, message: 'errUndo', subs: [] } : undefined));
    inner(hosts(a.el)[0]).click();
    await wait();
    toast()!.querySelector('button')!.click();
    await wait();
    expect(toast()!.textContent).toBe("Couldn't undo: that line changed in the file.");

    reply((m) => { if (m.type === 'mark') return ok(); throw new Error('gone'); });
    inner(hosts(a.el)[0]).click();
    await wait();
    toast()!.querySelector('button')!.click();
    await wait();
    expect(toast()!.textContent).toBe("Couldn't undo: that line changed in the file.");
  });

  it('a button is removed when its place is turned off or the card stops being a video', async () => {
    const [a] = load();
    await boot({});
    expect(hosts().length).toBeGreaterThan(0);
    store.settings = { ...(store.settings as object), places: { ...DEFAULTS.places, home: false } };
    listeners.forEach((l) => l({ settings: {} }, 'local'));
    await wait();
    expect(hosts(a.el).length).toBe(0);
    expect(hosts().length).toBe(hosts().filter((h) => readCard(h.closest('yt-lockup-view-model, ytd-rich-item-renderer')!)?.members).length); // only the members card (§3.2) keeps its place
  });

  it('AC-10, PG-6: teardown and disabling leave no watchmark-* node, toast included', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? ok() : undefined));
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(toast()).not.toBeNull();
    teardown();
    expect(ours()).toBe(0);

    await boot({});
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(toast()).not.toBeNull();
    store.settings = { ...(store.settings as object), enabled: false };
    listeners.forEach((l) => l({ settings: {} }, 'local'));
    await wait();
    expect(ours()).toBe(0);
  });

  it('YT-6: our own button going in schedules no extra pass', async () => {
    const [a] = load();
    await boot({});
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame');
    hosts(a.el)[0].remove();
    a.el.append(document.createElement('watchmark-button'));
    document.body.append(document.createElement('watchmark-toast'));
    await wait();
    expect(raf).not.toHaveBeenCalled();
  });
});
