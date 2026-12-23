// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { belowMenu, ensureButton, removeButton } from '../src/content/button';
import { findCards, readCard } from '../src/content/cards';
import { start, stop, teardown } from '../src/content/index';
import { MENU } from '../src/content/selectors';
import { pageCss } from '../src/content/styles';
import { DEFAULTS } from '../src/core/settings';
import type { Settings } from '../src/core/types';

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
// The status box, when it holds a toast (an emptied box stays on the page, TS-1).
const toast = () => {
  const b = document.querySelector('watchmark-toast')?.shadowRoot?.querySelector('[role="status"]') as HTMLElement | undefined;
  return b?.textContent ? b : null;
};
// Mark requests that wait for an explicit answer, in order.
function deferMarks() {
  const answers: ((r: Reply) => void)[] = [];
  send.mockImplementation((m: any) => (m.type === 'mark' ? new Promise((r) => answers.push(r)) : Promise.resolve(undefined)));
  return answers;
}
const writeList = (ids: string[]) => { store.settings = { ...(store.settings as object), text: list(ids) }; }; // what the worker's write does to storage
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
const ok = (message = 'toastAdded', vars: Record<string, string> = { file: 'seen-videos.md' }) => ({ ok: true, message, vars, undo: { where: 'file', patches: [] } });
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
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    const b = inner(hosts()[0]);
    expect(b.localName).toBe('button');
    expect(b.getAttribute('type')).toBe('button');
    expect(b.getAttribute('aria-pressed')).toBe('false');
    expect(b.getAttribute('aria-label')).toBe('Mark as seen');
    ensureButton(c.el, c.info, true, () => {}, 'en-US');
    expect(hosts().length).toBe(1); // updated, not added
    expect(b.getAttribute('aria-pressed')).toBe('true');
    expect(b.getAttribute('aria-label')).toBe('Remove from seen list');
    ensureButton(c.el, c.info, true, () => {}, 'pt-BR');
    expect(b.getAttribute('aria-label')).toBe('Tirar da lista de vistos');
  });

  it('BT-1: 44 x 44 px on a normal card, 32 px over the thumbnail on a compact one', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    const css = hosts()[0].shadowRoot!.querySelector('style')!.textContent!;
    expect(css).toMatch(/\.btn \{[^}]*width: 44px; height: 44px/);
    expect(css).toMatch(/:host\(\[data-compact\]\) \.btn \{[^}]*width: 32px; height: 32px/);
    expect(hosts()[0].hasAttribute('data-compact')).toBe(false);
  });

  it('BT-3: none of the four events reaches the card or the link; click, mousedown and pointerdown are default-prevented, touchstart is not (D-23); only click toggles', () => {
    const [c] = load();
    const onToggle = vi.fn();
    ensureButton(c.el, c.info, false, onToggle, 'en-US');
    const reached = vi.fn();
    const link = c.el.querySelector('a[href^="/watch?"]')!;
    for (const type of ['click', 'mousedown', 'pointerdown', 'touchstart']) {
      c.el.addEventListener(type, reached);
      link.addEventListener(type, reached);
    }
    for (const type of ['mousedown', 'pointerdown', 'touchstart', 'click']) {
      const e = new Event(type, { bubbles: true, cancelable: true, composed: true });
      inner(hosts()[0]).dispatchEvent(e);
      expect(e.defaultPrevented).toBe(type !== 'touchstart'); // a cancelled touchstart would drop the tap
    }
    expect(reached).not.toHaveBeenCalled();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('BT-3: Space and Enter keydown and keyup stop at the host, so YouTube\'s hotkeys never see them, and are never default-prevented; Tab passes', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    const reached = vi.fn();
    for (const type of ['keydown', 'keyup']) { c.el.addEventListener(type, reached); document.addEventListener(type, reached); }
    for (const key of [' ', 'Enter']) {
      for (const type of ['keydown', 'keyup']) {
        const e = new KeyboardEvent(type, { key, bubbles: true, cancelable: true, composed: true });
        inner(hosts()[0]).dispatchEvent(e);
        expect(e.defaultPrevented, `${type} ${key}`).toBe(false); // the button must still activate
      }
    }
    expect(reached).not.toHaveBeenCalled();
    inner(hosts()[0]).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, composed: true }));
    expect(reached).toHaveBeenCalled(); // Tab and the other keys are untouched
  });

  it('BT-4: on a normal card the button goes just before the menu container and never inside it', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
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
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    expect(hosts()[0].previousElementSibling).toBe(c.info.titleEl!.parentElement);
  });

  it('BT-4: a compact card gets the button in its thumbnail, marked data-compact, once', () => {
    const side = load('watch', '/watch').find((c) => c.info.compact && c.info.thumb)!;
    ensureButton(side.el, side.info, false, () => {}, 'en-US');
    ensureButton(side.el, side.info, true, () => {}, 'en-US');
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
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    const copy = c.el.cloneNode(true) as Element;
    document.body.append(copy);
    ensureButton(copy, readCard(copy)!, true, () => {}, 'en-US');
    expect(hosts(copy).length).toBe(1);
    expect(inner(hosts(copy)[0]).getAttribute('aria-pressed')).toBe('true');
  });

  it('removeButton takes it away', () => {
    const [c] = load();
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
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

  it('TS-3: ok:true shows "Added to {file}" with Undo, and the card stays marked: the stored state is read after the answer', async () => {
    const [a] = load();
    await boot({});
    reply((m) => { if (m.type !== 'mark') return undefined; writeList([a.info.id]); return ok(); }); // no storage event is delivered
    inner(hosts(a.el)[0]).click();
    await wait(80);
    expect(toast()!.textContent).toContain('Added to seen-videos.md');
    expect(toast()!.querySelector('button')!.textContent).toBe('Undo');
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    expect(inner(hosts(a.el)[0]).getAttribute('aria-pressed')).toBe('true');
  });

  it('LG-4: the button and the toast speak the language of the settings; the worker sends a key and its vars', async () => {
    const [a] = load();
    await boot({ patch: { language: 'pt-BR' } });
    expect(inner(hosts(a.el)[0]).getAttribute('aria-label')).toBe('Marcar como visto');
    reply((m) => (m.type === 'mark' ? ok() : undefined));
    inner(hosts(a.el)[0]).click();
    await wait(80);
    expect(toast()!.textContent).toContain('Adicionado a seen-videos.md');
    expect(toast()!.querySelector('button')!.textContent).toBe('Desfazer');
  });

  it('LG-3: a language change re-labels every button and sets lang on the hosts; a toast after it is in the new language (D-37)', async () => {
    const cards = load().slice(0, 3);
    await boot({ ids: [cards[0].info.id] });
    const labels = () => hosts().map((h) => inner(h).getAttribute('aria-label'));
    expect(labels()).toContain('Mark as seen');
    expect(labels()).toContain('Remove from seen list');
    expect(hosts().every((h) => h.lang === 'en-US')).toBe(true);
    store.settings = { ...(store.settings as object), language: 'pt-BR' };
    listeners.forEach((l) => l({ settings: {} }, 'local'));
    await wait();
    expect(new Set(labels())).toEqual(new Set(['Marcar como visto', 'Tirar da lista de vistos']));
    expect(hosts().every((h) => h.lang === 'pt-BR')).toBe(true);
    reply((m) => (m.type === 'mark' ? ok() : undefined));
    inner(hosts(cards[1].el)[0]).click();
    await wait(80);
    expect(toast()!.textContent).toContain('Adicionado a seen-videos.md');
    expect(document.querySelector('watchmark-toast')!.getAttribute('lang')).toBe('pt-BR');
  });

  it('TS-3: ok:true with nothing changed in storage (pasted text) does not leave the card on the pending decision', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? ok('toastLocalMarked', {}) : undefined)); // the list did not change
    inner(hosts(a.el)[0]).click();
    await wait(80);
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(inner(hosts(a.el)[0]).getAttribute('aria-pressed')).toBe('false');
  });

  it('TS-3: ok:false reverts the card and shows the error', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? { ok: false, message: 'errExpired', vars: { file: 'seen-videos.md' } } : undefined));
    inner(hosts(a.el)[0]).click();
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(inner(hosts(a.el)[0]).getAttribute('aria-pressed')).toBe('false');
    expect(toast()!.textContent).toBe('Chrome no longer allows access to seen-videos.md. Open Watchmark to allow it.');
    expect(toast()!.querySelector('button')).toBeNull();
  });

  it('a mark that gets no answer reverts the card and says so, whatever the source (the worker was restarting)', async () => {
    for (const patch of [{ source: 'url' as const, url: 'https://example.com/a.md' }, { source: 'text' as const }, { source: 'file' as const, writeOnMark: false }]) {
      const [a] = load();
      await boot({ patch, cache: { text: '', name: 'a.md', readAt: 1, state: 'ok' } });
      send.mockImplementation(async (m: any) => { if (m.type === 'mark') throw new Error('Could not establish connection'); });
      inner(hosts(a.el)[0]).click();
      await wait(80);
      expect(a.el.hasAttribute('data-wm')).toBe(false);
      expect(toast()!.textContent).toBe("Couldn't save that change. Try again.");
      stop();
      document.body.innerHTML = '';
    }
  });

  it('Undo sends the token, and a successful undo (message "") hides the toast with no text', async () => {
    const [a] = load();
    await boot({});
    reply((m) => (m.type === 'mark' ? ok() : m.type === 'undo' ? { ok: true, message: '', vars: {}, undo: { where: 'file', patches: [] } } : undefined));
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
    reply((m) => (m.type === 'mark' ? ok() : m.type === 'undo' ? { ok: false, message: 'errUndo', vars: {} } : undefined));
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
    expect(toast()!.textContent).toBe("Couldn't save that change. Try again."); // no answer: not "that line changed"
  });

  it('a button is removed when its place is turned off (only the members card, another place, keeps its button)', async () => {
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
    moveTo(a.el, 'AAAAAAAAAAA'); // control: a real change of the card does schedule a pass
    await wait(5);
    expect(raf).toHaveBeenCalled();
  });
});

describe('the button below an absolutely placed menu (BT-5, fixed blind)', () => {
  const menuBox = { top: 10, bottom: 50, left: 300, right: 340, width: 40 };
  const row = { top: 8, left: 0, right: 352, rtl: false };
  const rtlRow = { top: 8, left: 0, right: 352, rtl: true };
  const mirrored = { ...menuBox, left: 352 - 340, right: 352 - 300 }; // the same geometry flipped

  it('belowMenu: top is the menu bottom minus the row top, plus 4; end centers the host under the menu', () => {
    expect(belowMenu('absolute', menuBox, row, 44)).toEqual({ top: 46, end: 10 }); // menu center 320, host center 330 - 22 = 352 - 22 - 320
    expect(belowMenu('fixed', menuBox, row, 44)).toEqual({ top: 46, end: 10 });
  });

  it('belowMenu: right to left, the same geometry mirrored gives the same end', () => {
    expect(belowMenu('absolute', mirrored, rtlRow, 44)).toEqual({ top: 46, end: 10 });
    expect(belowMenu('absolute', { ...menuBox, left: 0, right: 40 }, rtlRow, 44)!.end).toBe(0);
  });

  it('belowMenu: null for an in-flow container or a width of 0 (not laid out yet)', () => {
    expect(belowMenu('static', menuBox, row, 44)).toBeNull();
    expect(belowMenu('relative', menuBox, row, 44)).toBeNull();
    expect(belowMenu('absolute', { ...menuBox, width: 0 }, row, 44)).toBeNull();
  });

  it('belowMenu: end is never below 0', () => {
    expect(belowMenu('absolute', { ...menuBox, left: 330, right: 370, width: 40 }, row, 44)!.end).toBe(0);
  });

  const stub = (position: string, rect = menuBox, direction = 'ltr') => {
    const box = document.querySelector(MENU)!.closest('.ytLockupMetadataViewModelMenuButton')!;
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(((el: Element, p?: string) => (el === box ? { position } : el === box.parentElement ? { direction } : real(el, p))) as typeof window.getComputedStyle);
    const boxRect = vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(rect as DOMRect);
    vi.spyOn(box.parentElement!, 'getBoundingClientRect').mockReturnValue(row as unknown as DOMRect);
    return { box, boxRect };
  };

  it('an absolute menu container: the host comes right after it, 4 px below it and centered under it', () => {
    const [c] = load();
    const { box } = stub('absolute');
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    expect(hosts()[0].previousElementSibling).toBe(box);
    expect(hosts()[0].style.getPropertyValue('margin-top')).toBe('46px');
    expect(hosts()[0].style.getPropertyValue('margin-inline-end')).toBe('10px');
  });

  it('a right-to-left row: the margin counts from the left edge, so it stays small', () => {
    const [c] = load();
    stub('absolute', mirrored as typeof menuBox, 'rtl');
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    expect(hosts()[0].style.getPropertyValue('margin-inline-end')).toBe('10px');
  });

  it('an in-flow menu container: the host stays before it, with no margins', () => {
    const [c] = load();
    const { box } = stub('static');
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    expect(hosts()[0].nextElementSibling).toBe(box);
    expect(hosts()[0].style.getPropertyValue('margin-top')).toBe('');
    expect(hosts()[0].style.getPropertyValue('margin-inline-end')).toBe('');
  });

  it('a second pass leaves the host where it is and measures nothing again', () => {
    const [c] = load();
    const { box, boxRect } = stub('absolute');
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    const host = hosts()[0];
    const before = boxRect.mock.calls.length;
    ensureButton(c.el, c.info, true, () => {}, 'en-US');
    expect(hosts()[0]).toBe(host);
    expect(host.previousElementSibling).toBe(box);
    expect(boxRect.mock.calls.length).toBe(before);
  });

  it('a width of 0 asks again on the next pass', () => {
    const [c] = load();
    const { box, boxRect } = stub('absolute', { ...menuBox, width: 0 });
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    expect(hosts()[0].style.getPropertyValue('margin-top')).toBe('');
    boxRect.mockReturnValue(menuBox as DOMRect);
    ensureButton(c.el, c.info, false, () => {}, 'en-US');
    expect(hosts()[0].previousElementSibling).toBe(box);
    expect(hosts()[0].style.getPropertyValue('margin-top')).toBe('46px');
  });
});

describe('the pending mark (TS-3, D-22)', () => {
  it('two quick clicks on one card: mark, then unmark; the first answer does not undo the second click', async () => {
    const [a] = load();
    await boot({});
    const answers = deferMarks();
    inner(hosts(a.el)[0]).click();
    inner(hosts(a.el)[0]).click();
    expect(calls('mark').map((m) => m.seen)).toEqual([true, false]);
    writeList([a.info.id]); // the first write reached the file
    answers[0](ok());
    await wait(80);
    expect(a.el.hasAttribute('data-wm')).toBe(false); // the newer click still wins
    writeList([]);
    answers[1](ok('toastRemoved'));
    await wait(80);
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(toast()!.textContent).toContain('Removed from seen-videos.md');
  });

  it('a card reused for another video before the answer: the new video keeps its own state, and a failure does not touch it', async () => {
    const [a, b] = load();
    await boot({ ids: [b.info.id] });
    const answers = deferMarks();
    inner(hosts(a.el)[0]).click();
    expect(a.el.getAttribute('data-wm')).toBe('seen');
    moveTo(a.el, b.info.id); // YouTube reuses the card for a video that is on the list
    await wait();
    expect(a.el.getAttribute('data-wm')).toBe('seen'); // b is seen by the list, not by a's pending mark
    moveTo(a.el, 'AAAAAAAAAAA'); // and now for a video that is not on it
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(inner(hosts(a.el)[0]).getAttribute('aria-pressed')).toBe('false');
    answers[0]({ ok: false, message: 'errLocked', vars: { file: 'seen-videos.md' } });
    await wait();
    expect(a.el.hasAttribute('data-wm')).toBe(false);
    expect(calls('mark')[0].video.id).toBe(a.info.id);
    expect(toast()!.textContent).toContain('in use by another app');
  });

  it('ok:false for an older click does not revert a newer one', async () => {
    const [a] = load();
    await boot({});
    const answers = deferMarks();
    for (let i = 0; i < 3; i++) inner(hosts(a.el)[0]).click(); // mark, unmark, mark
    expect(calls('mark').map((m) => m.seen)).toEqual([true, false, true]);
    answers[0]({ ok: false, message: 'errGeneric', vars: { file: 'seen-videos.md' } });
    await wait();
    expect(a.el.getAttribute('data-wm')).toBe('seen'); // the third click is still pending
    expect(toast()!.textContent).toContain("Couldn't write to seen-videos.md.");
  });

  it('a late undo answer does not close a newer toast', async () => {
    const [a, b] = load();
    await boot({});
    let undone!: (r: Reply) => void;
    send.mockImplementation((m: any) => (m.type === 'mark' ? Promise.resolve(ok()) : new Promise((r) => { undone = r; })));
    inner(hosts(a.el)[0]).click();
    await wait(80);
    toast()!.querySelector('button')!.click();
    await wait();
    inner(hosts(b.el)[0]).click(); // a newer toast
    await wait(80);
    undone({ ok: true, message: '', vars: {}, undo: { where: 'file', patches: [] } });
    await wait();
    expect(toast()!.textContent).toContain('Added to seen-videos.md');
  });

  it('the click acts on the card the button is in now (cardOf), not on the card it was drawn for', async () => {
    const [a, b] = load();
    await boot({});
    const host = hosts(a.el)[0];
    b.el.querySelector(MENU)!.closest('.ytLockupMetadataViewModelMenuButton')!.before(host); // the button ends up in b's card
    inner(host).click();
    await wait();
    expect(calls('mark')[0].video.id).toBe(b.info.id);
  });
});
