import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lineStatus, parseList } from '../src/core/parse';

const md = readFileSync('fixtures/seen-videos.md', 'utf8');
const V = (n: number) => `https://youtu.be/sample_000${n}`;

describe('Markdown list parser (MD-1 to MD-8, §2.2, §2.3)', () => {
  it('image 10: statuses with the section rule', () =>
    expect(parseList(md).map(l => lineStatus(l, 'section', 'Investing')))
      .toEqual(['seen', 'seen', 'seen', 'seen', 'seen', 'not-counted', 'not-counted']));
  it('image 9: statuses with the checked rule', () =>
    expect(parseList(md).map(l => lineStatus(l, 'checked', ''))).toEqual(['seen', 'seen', 'seen', 'seen', 'not-counted', 'seen', 'seen']));
  it('any rule: every valid link counts', () =>
    expect(parseList(md).map(l => lineStatus(l, 'any', ''))).toEqual(Array(7).fill('seen')));
  it('MD-1: CRLF and BOM give the same lines as LF', () =>
    expect(parseList('\uFEFF' + md.replace(/\n/g, '\r\n'))).toEqual(parseList(md)));
  it('MD-1: index is the 0-based line number of the original text', () =>
    expect(parseList(md).map(l => l.index)).toEqual([3, 4, 5, 6, 7, 10, 11]));

  it('MD-2: headings # to ######, closing hashes, sections end at any heading; fenced ``` and ~~~ blocks are ignored', () => {
    const t = ['- ' + V(0), '# A', '- ' + V(1), '## B ##', '- ' + V(2), '###### F  ', '- ' + V(3),
      '```', '# hidden', '- [x] ' + V(4), '```', '- ' + V(5),
      '~~~', '## hidden', '- ' + V(6), '~~~', '- ' + V(7),
      '####### seven', '#nospace', '# C#', '- ' + V(8)].join('\n');
    const lines = parseList(t);
    expect(lines.map(l => [l.id?.slice(-1) ?? l.raw, l.section])).toEqual([
      ['0', ''], ['1', 'A'], ['2', 'B'], ['3', 'F'], ['5', 'F'], ['7', 'F'],
      ['####### seven', 'F'], ['#nospace', 'F'], ['8', 'C#'],
    ]);
  });

  it('MD-3: markers - * +, any indentation, [X] counts as checked', () => {
    const lines = parseList([`- [x] ${V(1)}`, `* [X] ${V(2)}`, `+ [ ] ${V(3)}`, `    \t- ${V(4)}`, `  *   [x]   ${V(5)}`, V(6)].join('\n'));
    expect(lines.map(l => [l.listItem, l.checked])).toEqual([
      [true, true], [true, true], [true, false], [true, null], [true, true], [false, null],
    ]);
    expect(lines.map(l => lineStatus(l, 'checked', ''))).toEqual(['seen', 'seen', 'not-counted', 'not-counted', 'seen', 'not-counted']);
  });

  it('MD-4: the first video link on the line is the ID', () =>
    expect(parseList(`- [x] a ${V(2)} b ${V(1)}`)[0].id).toBe('sample_0002'));

  it('MD-5: titles', () => {
    expect(parseList('- [x] Great talk — https://youtu.be/sample_0001')[0].title).toBe('Great talk');
    expect(parseList('- [x] [A \\[b\\] [c]](https://youtu.be/sample_0001)')[0].title).toBe('A [b] [c]');
    expect(parseList('* https://youtu.be/sample_0001 | My title')[0].title).toBe('My title');
  });
  it('MD-5: link text with an escaped backslash, and a link after other text', () => {
    expect(parseList('- [A \\\\ B](https://youtu.be/sample_0001)')[0].title).toBe('A \\ B');
    expect(parseList('- see [T](https://youtu.be/sample_0001) now')[0].title).toBe('T');
  });
  it('MD-5: a link whose text is not for the video link gives the rest of the line', () =>
    expect(parseList('- [site](https://example.com) - https://youtu.be/sample_0001')[0].title).toBe('[site](https://example.com)'));
  it('MD-5: a line without a link keeps the rest of the line as its title', () => {
    expect(parseList('- [ ] — Watch later')[0].title).toBe('Watch later');
    expect(parseList('plain text')[0].title).toBe('plain text');
  });

  it('MD-6: a line without a valid link is no-link under every rule', () => {
    const lines = parseList(['- [x] no link here', '- [x] https://www.youtube.com/playlist?list=PL123', '- [x] ' + 'https://youtu.be/short', 'text'].join('\n'));
    expect(lines).toHaveLength(4);
    for (const l of lines) {
      expect(l.id).toBeNull();
      for (const rule of ['checked', 'any', 'section'] as const) expect(lineStatus(l, rule, '')).toBe('no-link');
    }
  });

  it('MD-6/§2.3: blank lines and headings are not listed', () =>
    expect(parseList('\n# H\n   \n\t\n## I\n')).toEqual([]));

  it('section names compare trimmed and case-insensitive', () => {
    expect(lineStatus(parseList(md)[0], 'section', '  investing ')).toBe('seen');
    expect(lineStatus(parseList(md)[5], 'section', '  investing ')).toBe('not-counted');
  });
  it('an empty section name matches nothing, not even lines before any heading', () =>
    expect(lineStatus(parseList('- ' + V(1))[0], 'section', ' ')).toBe('not-counted'));

  it('onlyVideo', () => {
    expect(parseList('- [x] [T](https://youtu.be/sample_0001)')[0].onlyVideo).toBe(true);
    expect(parseList('- [x] Title — https://youtu.be/sample_0001')[0].onlyVideo).toBe(true);
    expect(parseList('- [x] [T](https://youtu.be/sample_0001) great!')[0].onlyVideo).toBe(false);
    expect(parseList('- [T](https://youtu.be/sample_0001) [U](https://youtu.be/sample_0002)')[0].onlyVideo).toBe(false);
    expect(parseList('[T](https://youtu.be/sample_0001)')[0].onlyVideo).toBe(false); // not a list item
  });
  it('onlyVideo: a bare URL with text on both sides, or no link, is not only a video', () => {
    expect(parseList('- before https://youtu.be/sample_0001 after')[0].onlyVideo).toBe(false);
    expect(parseList('- https://youtu.be/sample_0001')[0].onlyVideo).toBe(true);
    expect(parseList('- no link')[0].onlyVideo).toBe(false);
  });

  it('MD-8: never throws', () => {
    for (const t of ['[', '- [x] [a](', '](', '\r', '\u0000', '- [x] [' + '['.repeat(10000), '```\n- [x] https://youtu.be/sample_0001', '#'.repeat(7) + ' x'])
      expect(() => parseList(t)).not.toThrow();
  });
  it('MD-8: unbalanced brackets before a link stay fast and give the rest of the line', () => {
    const t0 = Date.now();
    const l = parseList('- ' + '['.repeat(10000) + ' ' + V(1))[0];
    expect(l.id).toBe('sample_0001');
    expect(Date.now() - t0).toBeLessThan(500);
  });
  it('MD-8: a lone CR stays inside the line', () => {
    const l = parseList('- [x] a\rb ' + V(1))[0];
    expect([l.listItem, l.checked, l.title]).toEqual([true, true, 'a\rb']);
  });
});
