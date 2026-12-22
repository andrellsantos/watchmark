// Matching: the one place that decides if a card is seen (DET-1 to DET-5). Pure: no Chrome or DOM APIs.
import { lineStatus } from './parse';
import type { ParsedLine, Rule, SeenIndex, Verdict, Video } from './types';

/** DET-2: NFD, no combining marks, lowercase, runs of non letters/numbers become one space, trimmed. */
export function normalizeTitle(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** MD-7: an ID or title counts as seen if any line that has it counts. */
export function buildIndex(lines: ParsedLine[], rule: Rule, section: string, overrides: Record<string, boolean> = {}): SeenIndex {
  const ids = new Map<string, boolean>();
  const titles = new Map<string, boolean>();
  for (const line of lines) {
    if (line.id === null) continue;
    const seen = lineStatus(line, rule, section) === 'seen';
    ids.set(line.id, seen || ids.get(line.id) === true);
    const t = normalizeTitle(line.title);
    titles.set(t, seen || titles.get(t) === true);
  }
  return { ids, titles, overrides };
}

/** Unique IDs whose final state is seen: overrides applied over the file. */
export function seenCount(index: SeenIndex): number {
  const final = new Map(index.ids);
  for (const [id, seen] of Object.entries(index.overrides)) final.set(id, seen);
  let n = 0;
  for (const seen of final.values()) if (seen) n++;
  return n;
}

/** DET-4: override, then the link (even when false), then the title. */
export function decide(index: SeenIndex, card: Video, opts: { matchLink: boolean; matchTitle: boolean }): Verdict {
  if (card.id !== null && Object.hasOwn(index.overrides, card.id)) return { seen: index.overrides[card.id], by: 'override' };
  if (opts.matchLink && card.id !== null) {
    const byId = index.ids.get(card.id);
    if (byId !== undefined) return { seen: byId, by: 'link' };
  }
  if (opts.matchTitle) {
    const t = normalizeTitle(card.title);
    if (t !== '' && index.titles.get(t) === true) return { seen: true, by: 'title' };
  }
  return { seen: false, by: null };
}
