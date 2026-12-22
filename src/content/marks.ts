// Marks on YouTube's cards (D-09): the `data-wm` attribute and one badge in the thumbnail box.
import { decide } from '../core/match';
import { placeFor } from '../core/place';
import type { SeenIndex, Settings } from '../core/types';
import { renderBadge } from './badge';
import { readCard, type CardInfo } from './cards';

export interface PageCtx { index: SeenIndex; settings: Settings; pathname: string; version: number }
export interface CardResult { id: string; seen: boolean }
export interface Marker {
  /** Marks or clears one card. null: the card is not marked in this place, or is not a video (DET-6). */
  evaluate(card: Element, ctx: PageCtx): CardResult | null;
  clearAll(): void;
}

const BADGE = 'watchmark-badge';

export function createMarker(doc: Document): Marker {
  // What each card was last decided for. The key has everything the decision and the mark depend on, so a card that YouTube
  // reuses for another video (YT-2) or that moves to another page place gets a new key and is cleared before anything else.
  let cache = new WeakMap<Element, { key: string; seen: boolean }>();

  const clear = (card: Element) => {
    card.removeAttribute('data-wm');
    card.querySelectorAll('[data-wm]').forEach((e) => e.removeAttribute('data-wm')); // a moved subtree may carry marks (YT-2)
    card.querySelectorAll(BADGE).forEach((b) => b.remove());
    cache.delete(card);
  };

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
    if (!info || !place || !ctx.settings.places[place]) { clear(card); return null; }
    const key = `${ctx.version}\n${place}\n${info.id}\n${info.title}`;
    const prev = cache.get(card);
    if (prev?.key === key && intact(card, info, prev.seen, ctx.settings)) return { id: info.id, seen: prev.seen };

    clear(card);
    const { matchLink, matchTitle, mode } = ctx.settings;
    const seen = decide(ctx.index, { id: info.id, title: info.title }, { matchLink, matchTitle }).seen;
    cache.set(card, { key, seen });
    if (seen) {
      card.setAttribute('data-wm', 'seen');
      if (mode !== 'hide' && info.thumb) {
        const host = doc.createElement(BADGE);
        renderBadge(host, ctx.settings, info.compact);
        info.thumb.append(host);
      }
    }
    return { id: info.id, seen };
  };

  return {
    // YT-7: an unexpected error leaves the card with no mark at all. No mark is better than a wrong one.
    evaluate(card, ctx) {
      try { return run(card, ctx); } catch { clear(card); return null; }
    },
    clearAll() {
      doc.querySelectorAll('[data-wm]').forEach((c) => c.removeAttribute('data-wm'));
      doc.querySelectorAll(BADGE).forEach((b) => b.remove());
      cache = new WeakMap();
    },
  };
}
