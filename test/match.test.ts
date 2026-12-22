import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIndex, decide, normalizeTitle, seenCount } from '../src/core/match';
import { parseList } from '../src/core/parse';

const md = readFileSync('fixtures/seen-videos.md', 'utf8');
const both = { matchLink: true, matchTitle: true };
const idx = (text: string, overrides: Record<string, boolean> = {}) => buildIndex(parseList(text), 'checked', '', overrides);

describe('matching (DET-1 to DET-5, AC-2 to AC-4, SP-4)', () => {
  it('AC-3', () => {
    expect(normalizeTitle('PARE de escolher errado!')).toBe(normalizeTitle('Pare de escolher errado'));
    expect(normalizeTitle('Pare de escolher')).not.toBe(normalizeTitle('Pare de escolher errado'));
  });
  it('DET-2: accents, case and punctuation runs', () => expect(normalizeTitle('  Ação — é ÓTIMA!!  ')).toBe('acao e otima'));

  it.each([['checked', '', 6], ['any', '', 7], ['section', 'Investing', 5]] as const)('AC-2: %s %s → %i', (r, s, n) =>
    expect(seenCount(buildIndex(parseList(md), r, s))).toBe(n));

  it('AC-4: an ID in the file as [ ] is not marked even when its title matches a seen video', () => {
    const i = idx('- [ ] [Same](https://youtu.be/sample_0001)\n- [x] [Same](https://youtu.be/sample_0002)');
    expect(decide(i, { id: 'sample_0001', title: 'Same' }, both)).toEqual({ seen: false, by: 'link' });
  });
  it('DET-4: an ID not in the file falls back to the title', () => {
    const i = idx('- [x] [Same](https://youtu.be/sample_0002)');
    expect(decide(i, { id: 'sample_0009', title: 'same!' }, both)).toEqual({ seen: true, by: 'title' });
    expect(decide(i, { id: null, title: 'Same' }, both)).toEqual({ seen: true, by: 'title' });
  });
  it('DET-1: link matching is case-sensitive', () => {
    const i = idx('- [x] [One](https://youtu.be/sample_0002)');
    expect(decide(i, { id: 'sample_0002', title: 'Other' }, both)).toEqual({ seen: true, by: 'link' });
    expect(decide(i, { id: 'SAMPLE_0002', title: 'Other' }, both)).toEqual({ seen: false, by: null });
  });
  it('DET-2: an empty normalized title never matches', () => {
    const i = idx('- [x] [???](https://youtu.be/sample_0002)');
    expect(decide(i, { id: null, title: '!!!' }, both)).toEqual({ seen: false, by: null });
    expect(decide(i, { id: null, title: '' }, both)).toEqual({ seen: false, by: null });
  });
  it('DET-3: with matchLink off, the title decides even for an ID in the file', () => {
    const i = idx('- [ ] [Same](https://youtu.be/sample_0001)\n- [x] [Same](https://youtu.be/sample_0002)');
    const opts = { matchLink: false, matchTitle: true };
    expect(decide(i, { id: 'sample_0001', title: 'Same' }, opts)).toEqual({ seen: true, by: 'title' });
    expect(decide(i, { id: 'sample_0002', title: 'Different' }, opts)).toEqual({ seen: false, by: null });
  });
  it('DET-3: with matchTitle off, only the link decides', () => {
    const i = idx('- [x] [Same](https://youtu.be/sample_0002)');
    const opts = { matchLink: true, matchTitle: false };
    expect(decide(i, { id: 'sample_0009', title: 'Same' }, opts)).toEqual({ seen: false, by: null });
    expect(decide(i, { id: 'sample_0002', title: 'x' }, opts)).toEqual({ seen: true, by: 'link' });
  });
  it('MD-7: an ID or title counts as seen if any line with it counts', () => {
    const i = idx('- [ ] [Dup](https://youtu.be/sample_0001)\n- [x] [Dup](https://youtu.be/sample_0001)');
    expect(decide(i, { id: 'sample_0001', title: 'x' }, both)).toEqual({ seen: true, by: 'link' });
    expect(seenCount(i)).toBe(1);
  });
  it('WR-8: an override wins over the file', () => {
    const i = idx('- [x] [A](https://youtu.be/sample_0001)\n- [ ] [B](https://youtu.be/sample_0002)', { sample_0001: false, sample_0002: true });
    expect(decide(i, { id: 'sample_0001', title: 'A' }, both)).toEqual({ seen: false, by: 'override' });
    expect(decide(i, { id: 'sample_0002', title: 'B' }, both)).toEqual({ seen: true, by: 'override' });
    // applies whatever matchLink is
    expect(decide(i, { id: 'sample_0001', title: 'A' }, { matchLink: false, matchTitle: true })).toEqual({ seen: false, by: 'override' });
  });
  it('seenCount applies overrides over the file, including IDs not in it', () => {
    const i = idx('- [x] [A](https://youtu.be/sample_0001)\n- [ ] [B](https://youtu.be/sample_0002)',
      { sample_0001: false, sample_0002: true, sample_0003: true });
    expect(seenCount(i)).toBe(2);
  });

  it('SP-4: 100 decisions against a 5,000-line list take under 16 ms', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `- [x] [Video ${i}](https://youtu.be/${String(i).padStart(11, 'x')})`).join('\n');
    const index = buildIndex(parseList(text), 'checked', '');
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) decide(index, { id: String(i * 37).padStart(11, 'y'), title: `Video ${i * 41}` }, both);
    expect(performance.now() - t0).toBeLessThan(16);
  });
});
