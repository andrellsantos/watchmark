import { describe, expect, it } from 'vitest';
import { placeFor } from '../src/core/place';

describe('placeFor (§3.2, WH-1, D-12, D-13)', () => {
  it.each([
    ['/', {}, 'home'], ['/feed/subscriptions', {}, 'subscriptions'], ['/@chan/videos', {}, 'channel'], ['/channel/UC1/live', {}, 'channel'],
    ['/c/x', {}, 'channel'], ['/user/x', {}, 'channel'], ['/results', {}, 'search'], ['/watch', {}, 'recommended'],
    ['/watch', { panel: true }, 'playlists'], ['/playlist', {}, 'playlists'], ['/@chan', { members: true }, 'members'],
    ['/', { shorts: true }, 'shorts'], ['/', { shorts: true, members: true }, 'members'], ['/feed/history', {}, null],
  ])('placeFor(%s, %o) = %s', (p, c, want) =>
    expect(placeFor(p as string, { shorts: false, members: false, panel: false, ...c })).toBe(want));
});
