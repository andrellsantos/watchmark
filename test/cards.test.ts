// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { cardOf, findCards, readCard } from '../src/content/cards';
import { AD, CARDS } from '../src/content/selectors';

const DIR = 'fixtures/youtube';
// Top-level cards in each trimmed capture (fixtures-report.md). The captures are Portuguese, light theme.
const COUNTS: Record<string, number> = {
  home: 6, subscriptions: 5, channel: 4, members: 4, search: 5, watch: 4, 'watch-playlist': 5, playlist: 6, shorts: 3,
};
const load = (name: string) => { document.body.innerHTML = readFileSync(`${DIR}/${name}.html`, 'utf8'); return findCards(document.body); };
const infos = (name: string) => load(name).map((c) => readCard(c));

describe('fixtures', () => {
  it('every capture is in the table', () => {
    expect(readdirSync(DIR).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)).sort()).toEqual(Object.keys(COUNTS).sort());
  });

  describe.each(Object.entries(COUNTS))('%s', (name, count) => {
    it('YT-5: finds each top-level card once', () => {
      const cards = load(name);
      expect(cards.length).toBe(count);
      expect(cards.length).toBe(document.body.children.length);
    });
    it('every card that reads has an 11-character id and a non-empty title', () => {
      for (const c of infos(name)) if (c) { expect(c.id).toMatch(/^[A-Za-z0-9_-]{11}$/); expect(c.title).not.toBe(''); }
    });
  });

  it('AC-8: a newer card inside an older one counts once', () => {
    const cards = load('home');
    expect(document.querySelectorAll(CARDS.join(',')).length).toBeGreaterThan(cards.length);
    expect(cards.every((c) => c.matches('ytd-rich-item-renderer'))).toBe(true);
  });

  it('AC-8: older and newer cards are all found (Search has legacy, grid and Shorts; Watch has bare lockups)', () => {
    expect(load('search').map((c) => c.localName)).toEqual([
      'ytd-video-renderer', 'ytd-video-renderer', 'ytd-grid-video-renderer', 'ytm-shorts-lockup-view-model-v2', 'ytm-shorts-lockup-view-model-v2',
    ]);
    expect(load('watch').every((c) => c.localName === 'yt-lockup-view-model')).toBe(true);
  });

  it('DET-6: collections (mix, playlist, Liked) read as null, and every video reads', () => {
    for (const name of Object.keys(COUNTS)) {
      for (const c of load(name)) {
        const collection = !!c.querySelector('yt-collection-thumbnail-view-model');
        expect(readCard(c) === null, name).toBe(collection);
      }
    }
    expect(infos('home').filter((c) => c === null).length).toBe(1); // the Mix
    expect(infos('playlist').filter((c) => c === null).length).toBe(3); // the leftover Liked, playlist and Mix
  });

  it('DET-6: a music video with list=RD…&start_radio=1 is a video (D-20)', () => {
    const cards = load('home').filter((c) => /start_radio=1/.test(c.innerHTML) && !c.querySelector('yt-collection-thumbnail-view-model'));
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      const info = readCard(c)!;
      expect(info).not.toBeNull();
      expect(c.innerHTML).toContain(`v=${info.id}`);
    }
  });

  it('WH-2: members-only is found by structure, with no text (members and channel captures)', () => {
    const m = infos('members');
    expect(m.length).toBe(4);
    expect(m.every((c) => c?.members === true)).toBe(true);
    expect(infos('channel').filter((c) => c?.members).length).toBe(1);
    expect(infos('home').filter((c) => c?.members).length).toBe(1);
    expect(infos('watch').filter((c) => c?.members).length).toBe(2);
    expect(infos('search').filter((c) => c?.members).length).toBe(0);
  });

  it('shorts: shorts is true and the id comes from /shorts/', () => {
    const sh = infos('search').filter((c) => c?.shorts);
    expect(sh.length).toBe(2);
    for (const c of sh) expect(c!.compact).toBe(true);
    const home = load('home').find((c) => c.querySelector('ytm-shorts-lockup-view-model-v2'))!;
    const info = readCard(home)!;
    expect(info.shorts).toBe(true);
    expect(home.querySelector(`a[href^="/shorts/${info.id}"]`)).not.toBeNull();
    expect(infos('shorts').every((c) => c?.shorts)).toBe(true);
  });

  it('panel rows read panel true and are not compact', () => {
    const panel = infos('watch-playlist').filter((c) => c?.panel);
    expect(panel.length).toBe(3);
    expect(panel.every((c) => !c!.compact && !c!.shorts)).toBe(true);
  });

  it('compact: the bare lockups of the Watch sidebar are compact; Home cards are not', () => {
    expect(infos('watch').every((c) => c?.compact)).toBe(true);
    expect(infos('home').filter((c) => c && !c.shorts).every((c) => !c!.compact)).toBe(true);
  });

  it('titleEl and thumb are elements of the card', () => {
    for (const [i, c] of load('home').entries()) {
      const info = readCard(c);
      if (info) { expect(c.contains(info.titleEl)).toBe(true); expect(c.contains(info.thumb), `card ${i}`).toBe(true); }
    }
  });
});

describe('synthetic markup (not captured from YouTube)', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  const lockup = '<yt-lockup-view-model><a href="/watch?v=abcdefghijk"></a><yt-lockup-metadata-view-model><h3 title="A title"></h3></yt-lockup-metadata-view-model></yt-lockup-view-model>';

  it('the lockup sample reads', () => {
    document.body.innerHTML = lockup;
    expect(readCard(findCards(document.body)[0])).toMatchObject({ id: 'abcdefghijk', title: 'A title', compact: true });
  });

  it('DET-6: SYNTHETIC ad markup (no ad was captured; the tag names are unverified) reads as null', () => {
    for (const tag of AD.split(',').map((s) => s.trim())) {
      document.body.innerHTML = `<ytd-rich-item-renderer><${tag}>${lockup}</${tag}></ytd-rich-item-renderer>`;
      expect(readCard(findCards(document.body)[0]), tag).toBeNull();
      document.body.innerHTML = `<${tag}>${lockup}</${tag}>`;
      expect(readCard(document.body.firstElementChild!), tag).toBeNull();
    }
  });

  it('DET-6: a rich item with no lockup, and a card with no video link, read as null', () => {
    document.body.innerHTML = '<ytd-rich-item-renderer><div><a href="/watch?v=abcdefghijk">x</a></div></ytd-rich-item-renderer>';
    expect(readCard(findCards(document.body)[0])).toBeNull();
    document.body.innerHTML = '<ytd-video-renderer><a href="/@chan">Channel</a><a id="video-title" title="T"></a></ytd-video-renderer>';
    expect(readCard(findCards(document.body)[0])).toBeNull();
  });

  it('title: the attribute first, then the trimmed text', () => {
    document.body.innerHTML = '<ytd-video-renderer><a href="/watch?v=abcdefghijk"></a><a id="video-title">\n  Plain text  \n</a></ytd-video-renderer>';
    expect(readCard(findCards(document.body)[0])!.title).toBe('Plain text');
  });

  it('an empty title attribute falls back to the text (an empty title never matches)', () => {
    document.body.innerHTML = '<ytd-video-renderer><a href="/watch?v=abcdefghijk"></a><a id="video-title" title="">Fallback</a></ytd-video-renderer>';
    expect(readCard(findCards(document.body)[0])!.title).toBe('Fallback');
  });

  it('cardOf: the outermost card of a node, the node itself included, null outside a card (YT-5)', () => {
    document.body.innerHTML = `<ytd-rich-item-renderer id="outer"><div>${lockup}</div></ytd-rich-item-renderer><p id="p"></p>`;
    const outer = document.getElementById('outer')!;
    expect(cardOf(document.querySelector('h3')!)).toBe(outer); // the nearest card is the inner lockup; the outermost wins
    expect(cardOf(document.querySelector('yt-lockup-view-model')!)).toBe(outer);
    expect(cardOf(outer)).toBe(outer);
    expect(cardOf(document.getElementById('p')!)).toBeNull();
  });

  it('CARDS leaves out the v1 Shorts tag, which always sits inside v2 (YT-5)', () => {
    expect(CARDS).not.toContain('ytm-shorts-lockup-view-model');
  });
});
