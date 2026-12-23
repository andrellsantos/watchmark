// The interface language (LG-2, LG-4, LG-5, LG-7, D-30). Pure: no Chrome or DOM APIs.
import type { Settings } from './types';
import { en } from './strings/en';
import { pt } from './strings/pt';

export type Language = 'pt-BR' | 'en-US';
export type Key = keyof typeof en;
type Vars = Record<string, string | number>;

const DICT: Record<Language, Record<Key, string>> = { 'en-US': en, 'pt-BR': pt };

/** LG-2, D-31: any `pt` tag opens in Portuguese, everything else in English. */
export const defaultLanguage = (uiLanguage: string): Language => (/^pt\b/i.test(uiLanguage) ? 'pt-BR' : 'en-US');

export const formatNumber = (lang: Language, n: number): string => new Intl.NumberFormat(lang).format(n);

const fill = (lang: Language, v: string | number) => (typeof v === 'number' ? formatNumber(lang, v) : v);

/** The text of `key` with its `{name}` placeholders filled. A number goes through `formatNumber`. */
export const t = (lang: Language, key: Key, vars: Vars = {}): string =>
  DICT[lang][key].replace(/\{(\w+)\}/g, (hole, name: string) => (name in vars ? fill(lang, vars[name]) : hole));

/** D-30: the singular only for exactly 1, in both languages (CLDR puts 0 in Portuguese "one"). */
export const plural = (lang: Language, n: number, one: Key, many: Key, vars?: Vars): string => t(lang, n === 1 ? one : many, vars);

/** PO-11: the template split at its placeholders, so the caller can set each value apart (bold) with textContent. */
export const parts = (lang: Language, key: Key, vars: Vars): (string | { value: string })[] =>
  DICT[lang][key].split(/\{(\w+)\}/).map((s, i) => (i % 2 ? { value: fill(lang, vars[s] ?? `{${s}}`) } : s)).filter((p) => p !== '');

/** SF-11: "Connected, read 2 min ago" (the settings status line; the popup no longer shows a read time, PO-14). */
export function readAgo(lang: Language, readAt: number, now: number): string {
  const s = Math.max(0, now - readAt) / 1000;
  if (s < 60) return t(lang, 'connectedJustNow');
  const min = Math.floor(s / 60);
  if (min < 60) return t(lang, 'connectedMinAgo', { n: min });
  const h = Math.floor(min / 60);
  return h < 24 ? t(lang, 'connectedHoursAgo', { n: h }) : t(lang, 'connectedDaysAgo', { n: Math.floor(h / 24) });
}

/** PO-7: "yesterday at 9:14 PM", in local time. Older than yesterday: the date. */
export function readWhen(lang: Language, readAt: number, now: number): string {
  const d = new Date(readAt);
  const time = new Intl.DateTimeFormat(lang, { timeStyle: 'short' }).format(d);
  const day = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (day(d) === day(today)) return t(lang, 'whenToday', { time });
  if (day(d) === day(yesterday)) return t(lang, 'whenYesterday', { time });
  return t(lang, 'whenDate', { date: new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(d), time });
}

/** SA-8, LG-6: `badgeText` null is the language's default. An empty text shows the icon only, named with the default. */
export function badgeLabel(s: Pick<Settings, 'badgeText' | 'language'>): { text: string; name: string } {
  const def = t(s.language, 'badgeSeen');
  return { text: s.badgeText ?? def, name: s.badgeText || def };
}

/** LG-9: the name and first line of a file made by "Create a new file". */
export const newFile = (lang: Language): { name: string; text: string } => ({ name: t(lang, 'newFileName'), text: `${t(lang, 'newFileHeading')}\n` });
