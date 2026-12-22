import { describe, expect, it } from 'vitest';
import { DEFAULTS, setDetection, withDefaults } from '../src/core/settings';

describe('settings (§9.3, DET-3, AC-7)', () => {
  it('DEFAULTS equal §9.3', () =>
    expect(DEFAULTS).toEqual({
      schemaVersion: 1, enabled: true, source: 'file', url: '', text: '', rule: 'checked', section: '',
      autoReload: true, writeOnMark: true, mode: 'dim', dimStrength: 62, badgeText: 'Seen', badgeColor: '#C8F04A',
      badgeCorner: 'tl', matchLink: true, matchTitle: true,
      places: { home: true, subscriptions: true, channel: true, members: true, search: true, recommended: true, playlists: true, shorts: false },
    }));
  it('withDefaults fills missing keys and keeps the given ones', () => {
    const s = withDefaults({ places: { shorts: true }, mode: 'hide' });
    expect(s.places.home).toBe(true);
    expect(s.places.shorts).toBe(true);
    expect(s.mode).toBe('hide');
    expect(s.dimStrength).toBe(62);
  });
  it('withDefaults drops unknown keys and sets schemaVersion 1', () => {
    const s = withDefaults({ schemaVersion: 7, bogus: 1, places: { nope: true } });
    expect(s).toEqual(DEFAULTS);
    expect(s).not.toHaveProperty('bogus');
    expect(s.places).not.toHaveProperty('nope');
  });
  it.each([null, undefined, 'x', 42, [], { mode: 5, dimStrength: 'a', matchLink: 'yes', places: 'all' }])('withDefaults never throws on %j', bad =>
    expect(withDefaults(bad)).toEqual(DEFAULTS));
  it('withDefaults returns a fresh object', () => {
    const s = withDefaults(null);
    s.places.home = false;
    expect(DEFAULTS.places.home).toBe(true);
  });
  it('AC-7: turning off the last active detection option turns the other on', () => {
    expect(setDetection({ matchLink: true, matchTitle: false }, 'matchLink', false)).toEqual({ matchLink: false, matchTitle: true });
    expect(setDetection({ matchLink: false, matchTitle: true }, 'matchTitle', false)).toEqual({ matchLink: true, matchTitle: false });
  });
  it('DET-3: turning one off while the other is on, or anything on, changes only that option', () => {
    expect(setDetection({ matchLink: true, matchTitle: true }, 'matchLink', false)).toEqual({ matchLink: false, matchTitle: true });
    expect(setDetection({ matchLink: true, matchTitle: false }, 'matchTitle', true)).toEqual({ matchLink: true, matchTitle: true });
  });
});
