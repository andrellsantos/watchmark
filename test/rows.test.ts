// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { parseList } from '../src/core/parse';
import { mountRows, visibleRange } from '../src/options/rows';

describe('visibleRange (SF-9)', () => {
  it.each([
    [0, 450, 45, 5000, [0, 20]],
    [45000, 450, 45, 5000, [990, 1020]],
    [999999, 450, 45, 5000, [4980, 5000]], // a scrollTop past the end is clamped
    [0, 450, 45, 0, [0, 0]],
    [0, 450, 45, 3, [0, 3]],
    [0, 450, 45, 5000, [0, 20]],
  ])('scrollTop %i, viewport %i, row %i, %i rows -> %j', (top, view, row, count, range) => {
    expect(visibleRange(top, view, row, count)).toEqual(range);
  });

  it('overscan is a parameter', () => {
    expect(visibleRange(4500, 450, 45, 5000, 0)).toEqual([100, 110]);
  });
});

describe('the row pills and titles (SF-12, §2.3)', () => {
  const draw = (text: string, lang: 'en-US' | 'pt-BR') => {
    const host = document.createElement('div');
    mountRows(host)(parseList(text), 'checked', '', lang);
    return host;
  };
  const LIST = [
    '- [x] [A](https://www.youtube.com/watch?v=aaaaaaaaaaa)',
    '- [ ] [B](https://www.youtube.com/watch?v=bbbbbbbbbbb)',
    'a note',
  ].join('\n');

  it.each([['en-US', ['Seen', 'Not counted', 'No link']], ['pt-BR', ['Visto', 'Não conta', 'Sem link']]] as const)('the pill texts in %s', (lang, pills) => {
    expect([...draw(LIST, lang).querySelectorAll('.pill')].map((p) => p.textContent)).toEqual(pills);
  });

  it('a seen pill is its own class and the others do not take it', () => {
    expect([...draw(LIST, 'en-US').querySelectorAll('.pill')].map((p) => p.className)).toEqual(['pill seen', 'pill not-counted', 'pill no-link']);
  });

  it.each([['en-US', 'No title'], ['pt-BR', 'Sem título']] as const)('a bare link line shows "%s" as text in the title column, muted, and still has its status', (lang, text) => {
    const host = draw('- [x] https://www.youtube.com/watch?v=aaaaaaaaaaa', lang);
    const title = host.querySelector('.title')!;
    expect(title.textContent).toBe(text);
    expect(title.classList.contains('muted')).toBe(true);
    expect(title.hasAttribute('title')).toBe(false);
    expect(host.querySelector('.pill')!.textContent).toBe(lang === 'en-US' ? 'Seen' : 'Visto');
    expect(host.querySelector('.id')!.textContent).toBe('aaaaaaaaaaa');
  });

  it('a line with a title shows it, not muted', () => {
    const title = draw(LIST, 'en-US').querySelector('.title')!;
    expect(title.textContent).toBe('A');
    expect(title.classList.contains('muted')).toBe(false);
  });
});
