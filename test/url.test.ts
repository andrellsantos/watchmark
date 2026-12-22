import { describe, expect, it } from 'vitest';
import { toRawUrl } from '../src/core/url';

describe('toRawUrl (SF-2)', () => {
  it.each([
    ['https://github.com/a/b/blob/main/list.md', 'https://raw.githubusercontent.com/a/b/main/list.md'],
    ['https://github.com/a/b/blob/main/notes/seen%20videos.md', 'https://raw.githubusercontent.com/a/b/main/notes/seen%20videos.md'],
    ['  https://github.com/a/b/blob/main/list.md  ', 'https://raw.githubusercontent.com/a/b/main/list.md'],
    ['https://example.com/seen-videos.md', 'https://example.com/seen-videos.md'],
    ['https://raw.githubusercontent.com/a/b/main/list.md', 'https://raw.githubusercontent.com/a/b/main/list.md'],
    ['https://github.com/a/b', 'https://github.com/a/b'],
    ['http://example.com/x.md', null],
    ['http://github.com/a/b/blob/main/x.md', null],
    ['ftp://example.com/x.md', null],
    ['javascript:alert(1)', null],
    ['nope', null],
    ['', null],
    ['   ', null],
  ])('toRawUrl(%j) -> %j', (input, out) => {
    expect(toRawUrl(input)).toBe(out);
  });
});
