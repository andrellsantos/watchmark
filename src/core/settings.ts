// Settings defaults and the detection switch rule (§9.3, DET-3). Pure: no Chrome or DOM APIs.
import type { Settings } from './types';

export const DEFAULTS: Settings = {
  schemaVersion: 1,
  enabled: true,
  source: 'file',
  url: '',
  text: '',
  rule: 'checked',
  section: '',
  autoReload: true,
  writeOnMark: true,
  mode: 'dim',
  dimStrength: 62,
  badgeText: null,
  badgeColor: '#C8F04A',
  badgeCorner: 'tl',
  matchLink: true,
  matchTitle: true,
  language: 'en-US',
  places: { home: true, subscriptions: true, channel: true, members: true, search: true, recommended: true, playlists: true, shorts: false },
};

// Keeps each stored value whose type matches the default; recurses into objects. Never throws.
function merge<T>(def: T, stored: unknown): T {
  if (typeof def === 'object' && def !== null) {
    const src = typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
    return Object.fromEntries(Object.entries(def).map(([k, d]) => [k, merge(d, src[k])])) as T;
  }
  const ok = typeof stored === typeof def && (typeof def !== 'number' || Number.isFinite(stored));
  return ok ? (stored as T) : def;
}

/** Fills missing or mistyped keys, drops unknown ones, sets schemaVersion 1. */
export function withDefaults(stored: unknown): Settings {
  const s = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Record<keyof Settings, unknown>>;
  // D-31: the two fields merge cannot type-check from their default: one of two languages, and a text or null.
  return { ...merge(DEFAULTS, stored), schemaVersion: 1, language: s.language === 'pt-BR' ? 'pt-BR' : 'en-US', badgeText: typeof s.badgeText === 'string' ? s.badgeText : null };
}

/** DET-3: at least one option stays on; turning off the last active one turns the other on. */
export function setDetection(
  cur: { matchLink: boolean; matchTitle: boolean },
  which: 'matchLink' | 'matchTitle',
  on: boolean,
): { matchLink: boolean; matchTitle: boolean } {
  const other = which === 'matchLink' ? 'matchTitle' : 'matchLink';
  return { ...cur, [which]: on, [other]: on ? cur[other] : true } as { matchLink: boolean; matchTitle: boolean };
}

/** SA-2: the opacity of a dimmed thumbnail for a strength of 20 to 90. The page and the Appearance preview both use it. */
export const dimOpacity = (strength: number): number => Number((1 - strength / 100).toFixed(2));
