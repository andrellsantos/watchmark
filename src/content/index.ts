// The content script (a classic script, D-02): marks seen videos on YouTube and keeps the marks right as YouTube changes the page.
import { buildIndex } from '../core/match';
import { parseList } from '../core/parse';
import type { Settings } from '../core/types';
import type { Msg } from '../shared/messages';
import { listText, loadState, onState, type State } from '../shared/storage';
import { cardOf, findCards } from './cards';
import { createMarker, type CardResult, type PageCtx } from './marks';
import { INACTIVE_PAGE, TITLE } from './selectors';
import { pageCss } from './styles';

interface Session { teardown(): void; stop(): void }
let session: Session | null = null;

/** PG-6, AC-10: puts the page back as it was and stops watching. Keeps listening to settings, so turning marking on works. */
export function teardown(): void { session?.teardown(); }
/** Stops the script for good (a new `start`, or the extension went away). */
export function stop(): void { session?.stop(); session = null; }

// A node that is ours: nothing it does may schedule work (YT-6).
const own = (n: Node) => n instanceof Element && (n.localName.startsWith('watchmark-') || n.id === 'watchmark-style');
const send = (m: Msg) => { try { void chrome.runtime.sendMessage(m).catch(() => {}); } catch { /* the extension went away */ } };

export async function start(): Promise<void> {
  stop();
  const root = document.documentElement;
  const marker = createMarker(document);
  const results = new Map<Element, CardResult | null>(); // every card evaluated so far, for the count
  const dirty = new Set<Element>();
  let watched = new WeakSet<Element>(); // title elements already observed
  let ctx: Omit<PageCtx, 'pathname'> | null = null;
  let version = 0;
  let sent: { seen: number; total: number } | null = null;
  let raf = 0;
  let attached = false;
  let dead = false;
  let unsubscribe = () => {};

  const main = new MutationObserver((records) => {
    if (!live() || !attached) return;
    for (const r of records) {
      if (r.type === 'childList') {
        const nodes = [...r.addedNodes, ...r.removedNodes];
        if (nodes.every(own)) continue; // our own badge going in or out (YT-6)
        touch(r.target, false);
        r.addedNodes.forEach((n) => { if (!own(n)) touch(n, true); });
      } else touch(r.target, false); // an href
    }
    schedule();
  });
  const titles = new MutationObserver((records) => {
    if (!live() || !attached) return;
    records.forEach((r) => touch(r.target, false));
    schedule();
  });

  // Chrome removes `chrome.runtime.id` from a script whose extension was reloaded or updated: stop, with no more chrome calls (SP-5).
  function live(): boolean {
    if (dead) return false;
    if (!chrome.runtime?.id) {
      dead = true; // the same local cleanup as stop(), with no chrome call: a dead runtime fires no events, so the storage listener is not removed
      document.removeEventListener('yt-navigate-finish', onNavigate);
      restore();
      return false;
    }
    return true;
  }

  // A changed node dirties its OUTERMOST card (YT-5). An added node may also hold cards.
  function touch(node: Node | null, deep: boolean): void {
    const el = node instanceof Element ? node : node?.parentElement;
    if (!el) return;
    const card = cardOf(el);
    if (card) dirty.add(card);
    else if (deep) findCards(el).forEach((c) => dirty.add(c));
  }

  function schedule(): void {
    if (dirty.size && !raf) raf = requestAnimationFrame(flush);
  }

  function flush(): void {
    raf = 0;
    if (!live() || !attached) return;
    const cards = [...dirty];
    dirty.clear();
    cards.forEach(evaluate);
    report();
  }

  function evaluate(card: Element): void {
    if (!ctx) return;
    if (!card.isConnected) { results.delete(card); return; }
    results.set(card, marker.evaluate(card, { ...ctx, pathname: location.pathname }));
    const title = card.querySelector(TITLE); // YT-2: the title can change after the href
    if (title && !watched.has(title)) {
      watched.add(title);
      titles.observe(title, { characterData: true, childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
    }
  }

  function fullPass(): void {
    if (!live() || !attached) return;
    findCards(document).forEach(evaluate);
    report();
  }

  // D-06: unique IDs, and only for cards on the page now: a card of an earlier page that YouTube keeps in a [hidden] subtree is left out.
  function report(): void {
    const seen = new Set<string>();
    const all = new Set<string>();
    for (const [card, r] of results) {
      if (!card.isConnected) { results.delete(card); continue; }
      if (!r || card.closest(INACTIVE_PAGE)) continue;
      all.add(r.id);
      if (r.seen) seen.add(r.id);
    }
    if (sent?.seen === seen.size && sent.total === all.size) return;
    sent = { seen: seen.size, total: all.size };
    send({ type: 'count', ...sent });
  }

  function setPage(s: Settings): void {
    root.setAttribute('data-wm-mode', s.mode);
    root.style.setProperty('--wm-dim', String(Number((1 - s.dimStrength / 100).toFixed(2))));
    if (!document.getElementById('watchmark-style')) {
      const style = document.createElement('style');
      style.id = 'watchmark-style';
      style.textContent = pageCss();
      (document.head ?? root).append(style);
    }
  }

  function attach(): void {
    if (attached) return;
    attached = true;
    main.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] }); // YT-1
  }

  // The page as it was. No chrome calls: it also runs for an orphaned script.
  function restore(): void {
    main.disconnect();
    titles.disconnect();
    watched = new WeakSet();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    attached = false;
    dirty.clear();
    results.clear();
    sent = null;
    marker.clearAll();
    document.getElementById('watchmark-style')?.remove();
    root.removeAttribute('data-wm-mode');
    root.style.removeProperty('--wm-dim');
    if (!root.getAttribute('style')) root.removeAttribute('style');
  }

  // PG-5, PG-6: every change of settings, list or overrides lands here.
  function apply(s: State): void {
    if (!live()) return;
    if (!s.settings.enabled) { restore(); return; }
    ctx = {
      index: buildIndex(parseList(listText(s.settings, s.cache)), s.settings.rule, s.settings.section, s.overrides),
      settings: s.settings,
      version: ++version, // every cached decision is out of date
    };
    setPage(s.settings);
    attach();
    fullPass();
  }

  const onNavigate = () => fullPass(); // YT-3
  session = {
    teardown: restore,
    stop() {
      document.removeEventListener('yt-navigate-finish', onNavigate);
      if (!dead) { dead = true; try { unsubscribe(); } catch { /* the extension went away */ } }
      restore();
    },
  };
  marker.clearAll(); // leftovers of a script from before an extension reload
  document.addEventListener('yt-navigate-finish', onNavigate);
  unsubscribe = onState(apply);
  try { apply(await loadState()); } catch { /* the extension went away while loading */ }
  if (live()) send({ type: 'hello' });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.id) void start();
