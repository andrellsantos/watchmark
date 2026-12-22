import { describe, expect, it } from 'vitest';
import { findVideoLinks, videoIdFromUrl } from '../src/core/ids';

const ID = 'dQw4w9WgXcQ';

describe('video IDs from links (MD-4, AC-1)', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`, `http://youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?feature=share&v=${ID}&t=42s`, `https://youtu.be/${ID}`, `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`, `https://www.youtube.com/live/${ID}?feature=share`, `https://www.youtube.com/embed/${ID}`,
    `/watch?v=${ID}&list=PL123`,
  ])('AC-1: reads the ID from %s', u => expect(videoIdFromUrl(u)).toBe(ID));

  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXc', 'https://www.youtube.com/watch?v=dQw4w9WgXcQQ', 'https://youtu.be/dQw4w9WgXcQQ',
    'https://www.youtube.com/playlist?list=PL123', 'https://www.youtube.com/@channel', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://example.com/watch?v=dQw4w9WgXcQ', 'ftp://youtu.be/dQw4w9WgXcQ', 'not a url', '',
  ])('AC-1: rejects %s', u => expect(videoIdFromUrl(u)).toBeNull());

  it('MD-4: reads an ID followed by punctuation', () =>
    expect(videoIdFromUrl(`https://youtu.be/${ID}.`)).toBe(ID));

  it.each([
    `see https://youtu.be/${ID}.`, `**https://youtu.be/${ID}**`, `https://youtu.be/${ID},https://youtu.be/${ID}`,
  ])('MD-4: finds links in %s', line => {
    const ids = findVideoLinks(line).map(l => l.id);
    expect(ids).toEqual(line.includes(',') ? [ID, ID] : [ID]);
  });

  it('reports url, start and end without trailing punctuation', () => {
    const line = `see https://youtu.be/${ID}.`;
    const [l] = findVideoLinks(line);
    expect(l.url).toBe(`https://youtu.be/${ID}`);
    expect(l.start).toBe(4);
    expect(l.end).toBe(l.start + l.url.length);
    expect(line.slice(l.start, l.end)).toBe(l.url);
  });

  it('finds every link in a line', () =>
    expect(findVideoLinks(`- [A](https://youtu.be/${ID}) and https://www.youtube.com/shorts/sample_0021`).map(l => l.id)).toEqual([ID, 'sample_0021']));
});
