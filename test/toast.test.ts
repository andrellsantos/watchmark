// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeToast, hideToast, showToast } from '../src/content/toast';

const hosts = () => [...document.querySelectorAll('watchmark-toast')] as HTMLElement[];
const box = () => hosts()[0].shadowRoot!.querySelector('[role="status"]') as HTMLElement;
const shown = () => (hosts().length ? box().textContent! : '');
const fire = (el: Element, type: string) => el.dispatchEvent(new Event(type, { bubbles: false }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  hideToast();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the toast (TS-1, TS-2)', () => {
  it('TS-1: one host on the body, role=status, the text, and an Undo button that calls back', () => {
    const onUndo = vi.fn();
    showToast({ text: 'Added to seen-videos.md', undoLabel: 'Undo', onUndo });
    vi.advanceTimersByTime(20); // the first toast fills its box one frame after the box arrives
    expect(hosts().length).toBe(1);
    expect(hosts()[0].parentElement).toBe(document.body);
    expect(box().textContent).toContain('Added to seen-videos.md');
    const undo = box().querySelector('button')!;
    expect(undo.textContent).toBe('Undo');
    undo.click();
    expect(onUndo).toHaveBeenCalledTimes(1);
    undo.click(); // a second click on a disabled button does nothing
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('D-37: a toast open when the language changes keeps its text; the next one is in the new language, and the host says so', () => {
    showToast({ text: 'Added to a.md', lang: 'en-US' });
    vi.advanceTimersByTime(20);
    expect(hosts()[0].lang).toBe('en-US');
    expect(shown()).toBe('Added to a.md'); // the switch itself does nothing to it
    showToast({ text: 'Adicionado a a.md', lang: 'pt-BR' });
    expect(shown()).toBe('Adicionado a a.md');
    expect(hosts()[0].lang).toBe('pt-BR');
  });

  it('TS-1: no Undo button without a callback (an error toast)', () => {
    showToast({ text: "Couldn't write to a.md." });
    vi.advanceTimersByTime(20);
    expect(box().querySelector('button')).toBeNull();
  });

  it('SP-2: the text is text, never markup', () => {
    showToast({ text: '<img src=x onerror=alert(1)>' });
    vi.advanceTimersByTime(20);
    expect(box().querySelector('img')).toBeNull();
    expect(box().textContent).toContain('<img');
  });

  it('TS-1: the status box is there, empty, before its text arrives, so the text is a change to a live region', () => {
    showToast({ text: 'Added' });
    expect(box().getAttribute('role')).toBe('status');
    expect(box().textContent).toBe('');
    vi.advanceTimersByTime(20);
    expect(box().textContent).toBe('Added');
  });

  it('TS-1: a second toast reuses the same host and box and changes only the children, at once', () => {
    showToast({ text: 'first' });
    vi.advanceTimersByTime(20);
    const host = hosts()[0];
    const status = box();
    showToast({ text: 'second' });
    expect(hosts()).toEqual([host]);
    expect(box()).toBe(status);
    expect(box().textContent).toBe('second');
  });

  it('TS-2: closes at 6000 ms and not before; the host stays, empty', () => {
    showToast({ text: 'a' });
    vi.advanceTimersByTime(5999);
    expect(shown()).toBe('a');
    vi.advanceTimersByTime(1);
    expect(shown()).toBe('');
    expect(hosts().length).toBe(1);
  });

  it('TS-2: hover pauses the timer, leaving resumes with the time that was left', () => {
    showToast({ text: 'a' });
    vi.advanceTimersByTime(4000);
    fire(box(), 'mouseenter');
    vi.advanceTimersByTime(60000);
    expect(shown()).toBe('a');
    fire(box(), 'mouseleave');
    vi.advanceTimersByTime(1999);
    expect(shown()).toBe('a');
    vi.advanceTimersByTime(1);
    expect(shown()).toBe('');
  });

  it('TS-2: focus pauses too, and the timer waits for both hover and focus to end', () => {
    showToast({ text: 'a', undoLabel: 'Undo', onUndo: () => {} });
    vi.advanceTimersByTime(20);
    fire(box(), 'focusin');
    fire(box(), 'mouseenter');
    fire(box(), 'mouseleave');
    vi.advanceTimersByTime(60000);
    expect(shown()).toContain('a'); // still focused
    fire(box(), 'focusout');
    vi.advanceTimersByTime(6000);
    expect(shown()).toBe('');
  });

  it('TS-2: a new toast replaces the old one and has its own full 6000 ms', () => {
    showToast({ text: 'first' });
    vi.advanceTimersByTime(4000);
    showToast({ text: 'second' });
    expect(shown()).toBe('second');
    vi.advanceTimersByTime(3000); // 7000 ms after the first, 3000 after the second
    expect(shown()).toBe('second');
    vi.advanceTimersByTime(3000);
    expect(shown()).toBe('');
  });

  it('closeToast with a handle closes only that toast: a late answer cannot close a newer one', () => {
    const first = showToast({ text: 'first' });
    vi.advanceTimersByTime(20);
    const second = showToast({ text: 'second' });
    closeToast(first);
    expect(shown()).toBe('second');
    closeToast(second);
    expect(shown()).toBe('');
  });

  it('a toast replaced before its first frame never fills the old text', () => {
    showToast({ text: 'first' });
    showToast({ text: 'second' }); // same frame
    vi.advanceTimersByTime(20);
    expect(shown()).toBe('second');
  });

  it('hideToast (teardown, AC-10) removes the host and stops every timer', () => {
    showToast({ text: 'a' });
    hideToast();
    expect(hosts().length).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    showToast({ text: 'b' }); // and a later toast builds a new host
    vi.advanceTimersByTime(20);
    expect(shown()).toBe('b');
  });
});
