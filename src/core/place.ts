import type { Place } from './types';

// Where a card is marked (§3.2). Members only and Shorts come before the page (WH-1), members first (D-13).
// Any other page is never marked (D-12).
export function placeFor(pathname: string, card: { shorts: boolean; members: boolean; panel: boolean }): Place | null {
  if (card.members) return 'members';
  if (card.shorts) return 'shorts';
  if (pathname === '/') return 'home';
  if (pathname === '/feed/subscriptions') return 'subscriptions';
  if (/^\/(@[^/]+|channel\/|c\/|user\/)/.test(pathname)) return 'channel';
  if (pathname === '/results') return 'search';
  if (pathname === '/playlist') return 'playlists';
  if (pathname === '/watch') return card.panel ? 'playlists' : 'recommended';
  return null;
}
