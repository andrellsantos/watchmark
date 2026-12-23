// "Test a video" on the Detection tab (§7.3, SD-3, SD-4). Pure: no Chrome or DOM APIs.
import type { Key } from './i18n';
import { videoIdFromUrl } from './ids';
import { decide, normalizeTitle } from './match';
import { lineStatus } from './parse';
import type { ParsedLine, Rule, SeenIndex } from './types';

export type TestKind = 'empty' | 'seen-link' | 'seen-title' | 'not-seen-id' | 'not-seen-title' | 'no-id' | 'link-off' | 'title-off';
type Opts = { matchLink: boolean; matchTitle: boolean };

/** The §7.3 table as message keys: [title, message]. The messages with a file name take it as {file}. */
export const TEST_TEXT: Record<TestKind, [titleKey: Key, messageKey: Key]> = {
  empty: ['testEmptyTitle', 'testEmptyMsg'],
  'seen-link': ['testSeenTitle', 'testSeenLinkMsg'],
  'seen-title': ['testSeenTitle', 'testSeenTitleMsg'],
  'not-seen-id': ['testNotListedTitle', 'testNotListedIdMsg'],
  'not-seen-title': ['testNotListedTitle', 'testNotListedTitleMsg'],
  'no-id': ['testNoIdTitle', 'testNoIdMsg'],
  'link-off': ['testOffTitle', 'testLinkOffMsg'],
  'title-off': ['testOffTitle', 'testTitleOffMsg'],
};

const isLink = (s: string) => /^https?:\/\//i.test(s) || /youtube\.com\/|youtu\.be\//i.test(s);
const idOf = (s: string) => videoIdFromUrl(/^https?:\/\//i.test(s) ? s : `https://${s}`);

/** SD-3: the other option is forced off, so a link tests only the link and a title only the title. */
export function testVideo(input: string, index: SeenIndex, opts: Opts): TestKind {
  const s = input.trim();
  if (s === '') return 'empty';
  if (isLink(s)) {
    if (!opts.matchLink) return 'link-off';
    const id = idOf(s);
    if (id === null) return 'no-id';
    return decide(index, { id, title: '' }, { matchLink: true, matchTitle: false }).seen ? 'seen-link' : 'not-seen-id';
  }
  if (!opts.matchTitle) return 'title-off';
  return decide(index, { id: null, title: s }, { matchLink: false, matchTitle: true }).seen ? 'seen-title' : 'not-seen-title';
}

const seenLines = (lines: ParsedLine[], rule: Rule, section: string) => lines.filter((l) => l.id !== null && lineStatus(l, rule, section) === 'seen');

/** What the result card shows besides the message: the ID, and the title the file has for it. */
export function testDetails(kind: TestKind, input: string, lines: ParsedLine[], rule: Rule, section: string): { id: string | null; title: string } {
  const s = input.trim();
  const seen = seenLines(lines, rule, section);
  if (kind === 'seen-link') {
    const id = idOf(s);
    return { id, title: seen.find((l) => l.id === id)?.title ?? '' };
  }
  if (kind === 'seen-title') {
    const line = seen.find((l) => normalizeTitle(l.title) === normalizeTitle(s));
    return { id: line?.id ?? null, title: line?.title ?? '' };
  }
  return { id: kind === 'not-seen-id' ? idOf(s) : null, title: '' };
}

// [Proposed] SD-4: the screens' samples, used for the parts a list cannot fill.
const SAMPLE_LINK = 'https://www.youtube.com/watch?v=sample_0006&t=90s';
const SAMPLE_TITLE = 'pare de escolher errado';
const SAMPLE_NOT_LISTED = 'https://youtu.be/sample_0001';

/** SD-4: [a seen link, a seen title, a video that is not on the list]. The first two come from the user's list when it has them. */
export function samples(lines: ParsedLine[], rule: Rule = 'checked', section = ''): [string, string, string] {
  const seen = seenLines(lines, rule, section);
  const link = seen[0] ? `https://www.youtube.com/watch?v=${seen[0].id}` : SAMPLE_LINK;
  return [link, seen[1]?.title || SAMPLE_TITLE, SAMPLE_NOT_LISTED];
}
