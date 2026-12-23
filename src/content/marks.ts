// Marks on YouTube's cards (D-09): the `data-wm` attribute and one badge in the thumbnail box.
import { decide } from '../core/match';
import { placeFor } from '../core/place';
import type { SeenIndex, Settings } from '../core/types';
import { renderBadge } from './badge';
import { ensureButton, removeButton } from './button';
import { readCard, type CardInfo } from './cards';
import { hideToast } from './toast';

export interface PageCtx {
  index: SeenIndex; settings: Settings; pathname: string; version: number;
  /** TS-3: marks sent and not yet answered, by video ID. They win over the list, so the card flips at once. */
  pending?: ReadonlyMap<string, boolean>;
  /** Set when cards get a mark button (BT-1); called with the button that was clicked (the card is found from it at click time, YT-2). */
  onToggle?: (button: Element) => void;
}
export interface CardResult { id: string; seen: boolean }
export interface Marker {
  /** Marks or clears one card. null: the card is not marked in this place, or is not a video (DET-6). */
  evaluate(card: Element, ctx: PageCtx): CardResult | null;
  /** Removes every mark, button and the toast from the page. */
  clearAll(): void;
}

const BADGE = 'watchmark-badge';

export function createMarker(doc: Document): Marker {
  // What each card was last decided for. The key has everything the decision and the mark depend on, so a card that YouTube
  // reuses for another video (YT-2) or that moves to another page place gets a new key and is cleared before anything else.
  let cache = new WeakMap<Element, { key: string; seen: boolean }>();

  // The button is not part of a mark, so a new decision keeps it (a focused button must not be rebuilt under the user's hands).
  const clear = (card: Element) => {
    card.removeAttribute('data-wm');
    card.querySelectorAll('[data-wm]').forEach((e) => e.removeAttribute('data-wm')); // a moved subtree may carry marks (YT-2)
    card.querySelectorAll(BADGE).forEach((b) => b.remove());
    cache.delete(card);
  };
  const drop = (card: Element) => { clear(card); removeButton(card); };

  // The mark on the page is what it was decided to be: YouTube may have re-rendered the thumbnail and dropped our badge.
  // A stray badge or mark anywhere inside the card (a moved subtree) is not intact: a "Seen" badge on an unseen video is the worst case.
  const intact = (card: Element, info: CardInfo, seen: boolean, settings: Settings) => {
    const badges = card.querySelectorAll(BADGE).length;
    if (!seen) return !card.hasAttribute('data-wm') && !card.querySelector('[data-wm]') && badges === 0;
    const wantBadge = settings.mode !== 'hide' && !!info.thumb;
    return card.getAttribute('data-wm') === 'seen' && badges === (wantBadge ? 1 : 0) && (!wantBadge || [...info.thumb!.children].some((c) => c.localName === BADGE));
  };

  const run = (card: Element, ctx: PageCtx): CardResult | null => {
    const info = readCard(card);
    const place = info && placeFor(ctx.pathname, info);
    if (!info || !place || !ctx.settings.places[place]) { drop(card); return null; }
    const wait = ctx.pending?.get(info.id);
    const key = `${ctx.version}\n${place}\n${info.id}\n${info.title}\n${wait ?? ''}`;
    const prev = cache.get(card);
    // The button follows the decision on every pass: its state and place are cheap to check, and YouTube may have rebuilt the card around it.
    const sync = (seen: boolean) => {
      const { onToggle } = ctx;
      if (onToggle) ensureButton(card, info, seen, onToggle, ctx.settings.language); else removeButton(card);
    };
    if (prev?.key === key && intact(card, info, prev.seen, ctx.settings)) { sync(prev.seen); return { id: info.id, seen: prev.seen }; }

    clear(card);
    const { matchLink, matchTitle, mode } = ctx.settings;
    const seen = wait ?? decide(ctx.index, { id: info.id, title: info.title }, { matchLink, matchTitle }).seen;
    cache.set(card, { key, seen });
    if (seen) {
      card.setAttribute('data-wm', 'seen');
      if (mode !== 'hide' && info.thumb) {
        const host = doc.createElement(BADGE);
        renderBadge(host, ctx.settings, info.compact);
        info.thumb.append(host);
      }
    }
    sync(seen);
    return { id: info.id, seen };
  };

  return {
    // YT-7: an unexpected error leaves the card with no mark at all. No mark is better than a wrong one.
    evaluate(card, ctx) {
      try { return run(card, ctx); } catch { drop(card); return null; }
    },
    clearAll() {
      doc.querySelectorAll('[data-wm]').forEach((c) => c.removeAttribute('data-wm'));
      doc.querySelectorAll(`${BADGE}, watchmark-button`).forEach((b) => b.remove());
      hideToast(); // AC-10, PG-6: nothing of ours is left
      cache = new WeakMap();
    },
  };
}
