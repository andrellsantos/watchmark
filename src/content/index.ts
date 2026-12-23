// The content script (a classic script, D-02): marks seen videos on YouTube and keeps the marks right as YouTube changes the page.
import { buildIndex } from '../core/match';
import { parseList } from '../core/parse';
import { t } from '../core/i18n';
import { DEFAULTS, dimOpacity } from '../core/settings';
import type { Settings } from '../core/types';
import type { MarkResult, Msg } from '../shared/messages';
import { listText, loadState, onState, type State } from '../shared/storage';
import { cardOf, findCards, readCard } from './cards';
import { createMarker, type CardResult, type PageCtx } from './marks';
import { INACTIVE_PAGE, TITLE } from './selectors';
import { pageCss } from './styles';
import { closeToast, showToast, type ToastHandle } from './toast';

interface Session { teardown(): void; stop(): void }
let session: Session | null = null;

/** PG-6, AC-10: puts the page back as it was and stops watching. Keeps listening to settings, so turning marking on works. */
export function teardown(): void { session?.teardown(); }
/** Stops the script for good (a new `start`, or the extension went away). */
export function stop(): void { session?.stop(); session = null; }

// A node that is ours: nothing it does may schedule work (YT-6).
const own = (n: Node) => n instanceof Element && (n.localName.startsWith('watchmark-') || n.id === 'watchmark-style');
const send = (m: Msg) => { try { void chrome.runtime.sendMessage(m).catch(() => {}); } catch { /* the extension went away */ } };
/** A message with an answer. undefined: no answer (the worker restarted, or the extension went away). */
const ask = async (m: Msg): Promise<MarkResult | undefined> => {
  try { return (await chrome.runtime.sendMessage(m)) as MarkResult | undefined; } catch { return undefined; }
};

export async function start(): Promise<void> {
  stop();
  const root = document.documentElement;
  const marker = createMarker(document);
  const results = new Map<Element, CardResult | null>(); // every card evaluated so far, for the count
  const dirty = new Set<Element>();
  let watched = new WeakSet<Element>(); // title elements already observed
  let ctx: Omit<PageCtx, 'pathname'> | null = null;
  const pending = new Map<string, boolean>(); // TS-3: the card shows the new state while the worker writes
  const pendingNo = new Map<string, number>(); // which click set it: an older answer must not clear a newer click
  let clicks = 0;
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
    results.set(card, marker.evaluate(card, pageCtx(ctx)));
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

  const pageCtx = (c: Omit<PageCtx, 'pathname'>): PageCtx => ({ ...c, pathname: location.pathname });
  // A toast speaks the language of the settings now (D-37). No answer at all: the worker could not be reached.
  const lang = () => ctx?.settings.language ?? DEFAULTS.language;
  const say = (r: MarkResult | undefined) => t(lang(), r?.message || 'errUnreachable', r?.vars);

  // BT-3, YT-2: what a click acts on is read from the card NOW, and the card is found from the clicked button, not from the last pass:
  // YouTube may have reused the card, or moved the button, for another video since the button was drawn.
  async function toggle(button: Element): Promise<void> {
    const card = cardOf(button);
    if (!live() || !attached || !ctx || !card) return;
    const info = readCard(card);
    const now = info && marker.evaluate(card, pageCtx(ctx)); // fresh: the decision for this very video, pending marks included
    if (!info || !now) return;
    const seen = !now.seen;
    const no = ++clicks;
    pending.set(info.id, seen);
    pendingNo.set(info.id, no);
    fullPass();
    const r = await ask({ type: 'mark', video: { id: info.id, title: info.title }, seen });
    if (pendingNo.get(info.id) === no) { pending.delete(info.id); pendingNo.delete(info.id); }
    if (!live() || !attached) return;
    if (r?.ok) {
      // The worker has written the change before it answers, so the stored state is the truth now: read it and re-decide every card.
      // Waiting for the storage event would leave the card on the pending decision when nothing changed in storage.
      try { apply(await loadState()); } catch { fullPass(); }
      if (!live() || !attached) return;
      const toast = showToast({ text: say(r), lang: lang(), undoLabel: t(lang(), 'toastUndo'), onUndo: () => void undo(r.undo, toast) });
      return;
    }
    fullPass(); // TS-3: back to what the list says
    showToast({ text: say(r), lang: lang() });
  }

  // `from` is the toast the Undo button belongs to: a late answer must not close a newer toast.
  async function undo(token: Extract<Msg, { type: 'undo' }>['undo'], from: ToastHandle): Promise<void> {
    const r = await ask({ type: 'undo', undo: token });
    if (!live() || !attached) return;
    if (r?.ok && !r.message) closeToast(from); // the card follows the storage change
    else showToast({ text: say(r), lang: lang() });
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
    root.style.setProperty('--wm-dim', String(dimOpacity(s.dimStrength)));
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
    pending.clear();
    pendingNo.clear();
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
    // D-15: with a file to write to but none chosen, a mark could only fail, so there is no button.
    const canMark = !(s.settings.source === 'file' && s.settings.writeOnMark && s.cache.state === 'none');
    ctx = {
      index: buildIndex(parseList(listText(s.settings, s.cache)), s.settings.rule, s.settings.section, s.overrides),
      settings: s.settings,
      version: ++version, // every cached decision is out of date
      pending,
      onToggle: canMark ? (button) => void toggle(button) : undefined,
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
