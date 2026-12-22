import { videoIdFromUrl } from '../core/ids';
import { AD, CARDS, COLLECTION, COMPACT, INNER, LINK, MEMBERS, PANEL_ITEM, RICH, SHORTS, THUMB_BOX, TITLE } from './selectors';

export interface CardInfo {
  id: string; title: string; shorts: boolean; members: boolean; panel: boolean; compact: boolean;
  titleEl: Element | null; thumb: Element | null;
}

const ALL = CARDS.join(',');

// Outermost cards only (YT-5). YouTube keeps earlier pages' cards in the DOM (spike report §3.2), so hidden ones
// are not filtered here: Task 8 decides what to do with them.
export function findCards(root: ParentNode): Element[] {
  return [...root.querySelectorAll(ALL)].filter((el) => !el.parentElement?.closest(ALL));
}

/** The outermost card that holds `node`, or `node` itself when it is one (YT-5). `closest` would stop at an inner lockup. */
export function cardOf(node: Element): Element | null {
  let card: Element | null = null;
  for (let e: Element | null = node; e; e = e.parentElement) if (e.matches(ALL)) card = e;
  return card;
}

// null: an ad, a collection (mix, playlist, Liked), or a card with no video link (DET-6).
export function readCard(card: Element): CardInfo | null {
  if (card.matches(AD) || card.querySelector(AD) || card.querySelector(COLLECTION)) return null;
  if (card.matches(RICH) && !card.querySelector(INNER)) return null;
  const href = card.querySelector(LINK)?.getAttribute('href');
  const id = href ? videoIdFromUrl(href) : null;
  if (!id) return null;
  const titleEl = card.querySelector(TITLE);
  const shorts = card.matches(SHORTS) || !!card.querySelector(SHORTS);
  return {
    id,
    title: (titleEl?.getAttribute('title') || titleEl?.textContent || '').trim(), // `||`: an empty title="" falls back to the text
    shorts,
    members: !!card.querySelector(MEMBERS),
    panel: card.matches(PANEL_ITEM),
    compact: shorts || card.matches(COMPACT),
    titleEl,
    thumb: card.querySelector(THUMB_BOX),
  };
}
