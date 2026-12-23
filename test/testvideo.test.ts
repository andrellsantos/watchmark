import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/core/match';
import { parseList } from '../src/core/parse';
import { samples, TEST_TEXT, testDetails, testVideo, type TestKind } from '../src/core/testvideo';
import { t } from '../src/core/i18n';

const LIST = [
  '- [x] [Pare de escolher errado](https://www.youtube.com/watch?v=sample_0008)',
  '- [x] [Esse é o momento certo](https://www.youtube.com/watch?v=sample_0006)',
  '- [ ] [Not counted yet](https://www.youtube.com/watch?v=sample_0003)',
].join('\n');
const lines = parseList(LIST);
const index = buildIndex(lines, 'checked', '');
const both = { matchLink: true, matchTitle: true };
const kind = (input: string, opts = both, i = index) => testVideo(input, i, opts);

describe('testVideo: one test per row of the §7.3 table (SD-3)', () => {
  it('Seen, by link', () => expect(kind('https://www.youtube.com/watch?v=sample_0006&t=90s')).toBe('seen-link'));
  it('Seen, by title, ignoring case and punctuation (DET-2)', () => expect(kind('pare de escolher errado!')).toBe('seen-title'));
  it('Valid ID, not seen', () => {
    expect(kind('https://youtu.be/sample_0001')).toBe('not-seen-id');
    expect(kind('https://www.youtube.com/watch?v=sample_0003')).toBe('not-seen-id'); // listed as [ ]: not counted (AC-4)
  });
  it('Title, not seen', () => expect(kind('a video nobody listed')).toBe('not-seen-title'));
  it('YouTube link without an ID, or other URL', () => {
    expect(kind('https://www.youtube.com/feed/subscriptions')).toBe('no-id');
    expect(kind('https://example.com/watch?v=sample_0006')).toBe('no-id');
    expect(kind('youtube.com/watch')).toBe('no-id');
  });
  it('Empty', () => {
    expect(kind('')).toBe('empty');
    expect(kind('   ')).toBe('empty');
  });
  it('Matching option is off: a link with Link ID off', () => {
    expect(kind('https://www.youtube.com/watch?v=sample_0006', { matchLink: false, matchTitle: true })).toBe('link-off');
  });
  it('Matching option is off: a title with Video title off', () => {
    expect(kind('Pare de escolher errado', { matchLink: true, matchTitle: false })).toBe('title-off');
  });

  it('a link tests only the link, and a title only the title (SD-3)', () => {
    // sample_0001 is not in the list; a link never falls back to a title, and a title never reads an ID
    expect(kind('sample_0006')).toBe('not-seen-title');
    expect(kind('youtu.be/sample_0006')).toBe('seen-link');
    expect(kind('http://youtu.be/sample_0006')).toBe('seen-link');
  });
  it('an override wins, like on the page (WR-8)', () => {
    const o = buildIndex(lines, 'checked', '', { sample_0006: false, sample_0001: true });
    expect(kind('https://youtu.be/sample_0006', both, o)).toBe('not-seen-id');
    expect(kind('https://youtu.be/sample_0001', both, o)).toBe('seen-link');
  });
});

describe('testDetails', () => {
  it('a link match shows the ID and the title in the file', () => {
    expect(testDetails('seen-link', 'https://youtu.be/sample_0006', lines, 'checked', '')).toEqual({ id: 'sample_0006', title: 'Esse é o momento certo' });
  });
  it('a title match shows the ID and the title in the file', () => {
    expect(testDetails('seen-title', 'PARE de escolher errado', lines, 'checked', '')).toEqual({ id: 'sample_0008', title: 'Pare de escolher errado' });
  });
  it('an ID that is not on the list shows only the ID; the rest shows nothing', () => {
    expect(testDetails('not-seen-id', 'https://youtu.be/sample_0001', lines, 'checked', '')).toEqual({ id: 'sample_0001', title: '' });
    expect(testDetails('not-seen-title', 'x', lines, 'checked', '')).toEqual({ id: null, title: '' });
    expect(testDetails('empty', '', lines, 'checked', '')).toEqual({ id: null, title: '' });
  });
});

describe('TEST_TEXT is the §7.3 table, verbatim', () => {
  const text = (k: TestKind) => {
    const [title, msg] = TEST_TEXT[k];
    return [t('en-US', title), t('en-US', msg, { file: 'seen-videos.md' })];
  };
  it.each([
    ['seen-link', ['Already seen', 'Recognized by the link ID.']],
    ['seen-title', ['Already seen', 'Recognized by the title.']],
    ['not-seen-id', ['Not on the list', 'This ID is not marked as seen in seen-videos.md.']],
    ['not-seen-title', ['Not on the list', 'No seen video has this title in seen-videos.md.']],
    ['no-id', ['Link without an ID', 'Check that the address is a YouTube video.']],
    ['link-off', ['Option turned off', 'Turn on “Link ID” to test a link.']],
    ['title-off', ['Option turned off', 'Turn on “Video title” to test a title.']],
    ['empty', ['Nothing to test', 'Paste a link or type a video title.']],
  ] as [TestKind, string[]][])('%s', (k, expected) => expect(text(k)).toEqual(expected));
});

describe('TEST_TEXT in Portuguese (§7.3, SD-5)', () => {
  const text = (k: TestKind) => {
    const [title, msg] = TEST_TEXT[k];
    return [t('pt-BR', title), t('pt-BR', msg, { file: 'seen-videos.md' })];
  };
  it.each([
    ['seen-link', ['Já visto', 'Reconhecido pelo ID do link.']],
    ['not-seen-id', ['Fora da lista', 'Este ID não está como visto em seen-videos.md.']],
    ['link-off', ['Opção desligada', 'Ligue “ID do link” para testar um link.']],
  ] as [TestKind, string[]][])('%s', (k, expected) => expect(text(k)).toEqual(expected));
});

describe('samples (SD-4)', () => {
  it('takes the link of the first seen line, the title of the second, and a fixed one that is not listed', () => {
    expect(samples(lines)).toEqual(['https://www.youtube.com/watch?v=sample_0008', 'Esse é o momento certo', 'https://youtu.be/sample_0001']);
  });
  it('skips lines that do not count as seen', () => {
    const l = parseList('- [ ] [Skip](https://youtu.be/sample_0003)\n- [x] [One](https://youtu.be/sample_0002)\n- [x] [Two](https://youtu.be/sample_0005)');
    expect(samples(l)).toEqual(['https://www.youtube.com/watch?v=sample_0002', 'Two', 'https://youtu.be/sample_0001']);
  });
  it('with an empty list, uses the screens\' samples ([Proposed] SD-4)', () => {
    expect(samples([])).toEqual(['https://www.youtube.com/watch?v=sample_0006&t=90s', 'pare de escolher errado', 'https://youtu.be/sample_0001']);
  });
  it('with one seen line, only the title falls back', () => {
    expect(samples(parseList('- [x] [One](https://youtu.be/sample_0002)'))).toEqual(['https://www.youtube.com/watch?v=sample_0002', 'pare de escolher errado', 'https://youtu.be/sample_0001']);
  });
  it('the samples give the three results the screens show, with the screens\' own list', () => {
    const l = parseList(['- [x] [Esse é o momento certo de comprar ações, segundo Philip Fisher](https://www.youtube.com/watch?v=sample_0006)', '- [x] [Pare de escolher errado](https://www.youtube.com/watch?v=sample_0008)'].join('\n'));
    const i = buildIndex(l, 'checked', '');
    expect(samples([]).map((s) => testVideo(s, i, both))).toEqual(['seen-link', 'seen-title', 'not-seen-id']);
  });
});
