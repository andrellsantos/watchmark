import { describe, expect, it } from 'vitest';
import { en } from '../src/core/strings/en';
import { pt } from '../src/core/strings/pt';
import { t, plural, defaultLanguage, formatNumber, readAgo, readWhen, badgeLabel, newFile, parts, type Key } from '../src/core/i18n';

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const sp = (s: string) => s.replace(/[\u202f\u00a0]/g, ' '); // ICU puts a narrow space before AM/PM

describe('dictionaries and t (LG-4, LG-5, LG-7, AC-17, D-30)', () => {
  it('AC-17: the same keys and placeholders, nothing empty, never "WatchMark"', () => {
    expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en) as Key[]) {
      expect(holes(pt[k]), k).toEqual(holes(en[k]));
      expect(en[k].trim(), k).not.toBe('');
      expect(pt[k].trim(), k).not.toBe('');
      expect(en[k] + pt[k], k).not.toContain('WatchMark');
    }
  });
  it('AC-17, LG-2: defaultLanguage', () => {
    for (const ui of ['pt-BR', 'pt-PT', 'pt', 'PT-br']) expect(defaultLanguage(ui)).toBe('pt-BR');
    for (const ui of ['en-GB', 'en-US', 'es', 'fr-CA', '']) expect(defaultLanguage(ui)).toBe('en-US');
  });
  it('t fills placeholders, strings.json copy, NM-1', () => {
    expect(t('en-US', 'toastLocalMarked')).toBe('Marked in Watchmark only');
    expect(t('pt-BR', 'toastLocalMarked')).toBe('Marcado só no Watchmark');
    expect(t('pt-BR', 'toastAdded', { file: 'a.md' })).toBe('Adicionado a a.md');
  });
  it('D-30: singular only for 1, in both languages', () => {
    // keys added here for the test; Task 6 uses them for the list title
    expect(plural('en-US', 0, 'listTitleOne', 'listTitleMany', { count: 0 })).toBe('0 seen videos in the list');
    expect(plural('pt-BR', 0, 'listTitleOne', 'listTitleMany', { count: 0 })).toBe('0 vídeos vistos na lista');
    expect(plural('pt-BR', 1, 'listTitleOne', 'listTitleMany', { count: 1 })).toBe('1 vídeo visto na lista');
    expect(plural('en-US', 1234, 'listTitleOne', 'listTitleMany', { count: 1234 })).toBe('1,234 seen videos in the list');
    expect(plural('pt-BR', 1234, 'listTitleOne', 'listTitleMany', { count: 1234 })).toBe('1.234 vídeos vistos na lista');
  });
  it('LG-7: numbers and times through Intl', () => {
    expect(formatNumber('en-US', 1234)).toBe('1,234');
    expect(formatNumber('pt-BR', 1234)).toBe('1.234');
    const now = new Date(2026, 11, 23, 10, 0).getTime();
    expect(readAgo('en-US', now - 120_000, now)).toBe('Connected, read 2 min ago');
    expect(readAgo('pt-BR', now - 120_000, now)).toBe('Conectado, lido há 2 min');
    expect(readAgo('en-US', now - 3 * 3600_000, now)).toBe('Connected, read 3 h ago');
    expect(readAgo('pt-BR', now - 2 * 86400_000, now)).toBe('Conectado, lido há 2 d');
    expect(readAgo('pt-BR', now, now)).toBe('Conectado, lido agora');
    const yesterday = new Date(2026, 11, 22, 21, 14).getTime();
    expect(sp(readWhen('en-US', yesterday, now))).toBe('yesterday at 9:14 PM');
    expect(readWhen('pt-BR', yesterday, now)).toBe('ontem às 21:14');
  });
  it('LG-7: an older date goes through Intl too', () => {
    const now = new Date(2026, 11, 23, 10, 0).getTime();
    const older = new Date(2026, 11, 19, 7, 30).getTime();
    expect(sp(readWhen('en-US', older, now))).toBe('Dec 19, 2026 at 7:30 AM');
    expect(readWhen('pt-BR', older, now)).toBe('19 de dez. de 2026 às 07:30');
  });
  it('SA-8, LG-6: badgeLabel', () => {
    expect(badgeLabel({ badgeText: null, language: 'en-US' })).toEqual({ text: 'Seen', name: 'Seen' });
    expect(badgeLabel({ badgeText: null, language: 'pt-BR' })).toEqual({ text: 'Já vi', name: 'Já vi' });
    expect(badgeLabel({ badgeText: 'Assistido', language: 'en-US' })).toEqual({ text: 'Assistido', name: 'Assistido' });
    expect(badgeLabel({ badgeText: '', language: 'pt-BR' })).toEqual({ text: '', name: 'Já vi' });
  });
  it('LG-9: newFile', () => {
    expect(newFile('en-US')).toEqual({ name: 'seen-videos.md', text: '# Seen videos\n' });
    expect(newFile('pt-BR')).toEqual({ name: 'videos-vistos.md', text: '# Vídeos vistos\n' });
  });
  it('parts: placeholders apart for bold numbers', () => {
    expect(parts('en-US', 'popupCount', { seen: 4, total: 9 })).toEqual([{ value: '4' }, ' of ', { value: '9' }, ' seen here']);
    expect(parts('pt-BR', 'popupCount', { seen: 1234, total: 2000 })).toEqual([{ value: '1.234' }, ' de ', { value: '2.000' }, ' já vistos aqui']);
  });
});
